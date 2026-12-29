import { confirmAction } from '../../../core/feedback/admin-alerts';
import { Component, inject, ChangeDetectorRef, DestroyRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe, NgTemplateOutlet, JsonPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationService, type Catalog } from './services/navigation.service';
import type { Config, Menu, Preview } from './models/navigation';
@Component({
  imports: [FormsModule, RouterLink, DatePipe, NgTemplateOutlet, JsonPipe],
  templateUrl: './navigation.page.html',
  styleUrl: './navigation.page.scss',
})
export class NavigationPage {
  private visible = new Set<string>();

  accessReason(menu: Menu): string {
    if (!this.preview) return '';
    if (this.visible.has(menu.key)) return '';
    const reason = this.preview.hidden[menu.key];
    if (reason?.startsWith('Module unavailable')) {
      const code = menu.module || this.data?.routes.find(r => r.key === menu.route)?.module;
      if (code && this.assignment(code) === 'Unassigned') return 'Module not assigned: ' + code;
      if (code && this.assignment(code) === 'Disabled') return 'Module disabled: ' + code;
    }
    if (reason) return reason;
    return menu.parent ? 'Parent menu hidden' : 'Not in the menu preview';
  }
  menuFixes() {
    const fixes = new Map<string, string>();
    if (!this.preview || this.simulation || this.dirty ||
        !this.roles.some(r => r.id === this.role && r.code === 'SCHOOL_ADMIN')) return fixes;
    for (const menu of this.menus) {
      const reason = this.preview.hidden[menu.key];
      if (!reason) continue;
      const route = this.data?.routes.find(r => r.key === menu.route);
      const code = menu.module || route?.module;
      if (!code || code === 'website') continue;
      if (reason.startsWith('Module unavailable') && this.assignment(code) !== 'Assigned') {
        fixes.set(code, 'Enable');
      } else if (reason.startsWith('Missing ') && route?.module === code &&
                 reason === 'Missing ' + route.permission && this.preview.modules.includes(code)) {
        fixes.set(code, 'Repair access for');
      }
    }
    return fixes;
  }

  async enableAdminModule(code: string) {
    const school = this.schoolInfo;
    if (!school || this.busy || !this.menuFixes().has(code)) return;
    const permissions = new Set(this.data?.routes
      .filter(r => r.module === code && !r.admin && r.permission)
      .map(r => r.permission.split('|')[0]));
    if (!await confirmAction(
      'Enable ' + code + ' for ' + school.slug + ' and grant the School Admin role these menu permissions: ' +
      [...permissions].join(', ') + '? This saves immediately.', 'Confirm')) return;
    if (school !== this.schoolInfo || this.busy || !this.menuFixes().has(code)) return;
    this.busy = true;
    this.error = this.message = '';
    try {
      await this.service.enableModule(school.id, code);
      school.modules = [...school.modules.filter(m => m.moduleCode !== code), {moduleCode: code, enabled: true}];
      this.message = code + ' enabled for ' + school.slug + '. Subscription and menu restrictions still apply.';
      await this.refresh();
    } catch {
      this.error = 'Could not enable ' + code + '. Check module availability and the system School Admin role.';
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }
  private service = inject(NavigationService);
  private cd = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute);
  tabs = [
    ['dashboard', 'Menu dashboard', 'grid', 'Overview'],
    ['menus', 'Manage menus', 'list-ul', 'Menus'],
    ['ordering', 'Menu ordering', 'arrows-move', 'Ordering'],
    ['modules', 'Module mapping', 'boxes', 'Modules'],
    ['plans', 'Subscription mapping', 'layers', 'Plans'],
    ['schools', 'School-wise access', 'building', 'Schools'],
    ['roles', 'Role-wise access', 'people', 'Roles'],
    ['preview', 'Menu preview', 'eye', 'Preview'],
    ['history', 'Audit history', 'clock-history', 'History'],
  ];
  tab = 'dashboard';
  data?: Catalog;
  original?: Config;
  error = '';
  message = '';
  reason = '';
  busy = false;
  school = '';
  role = '';
  plan = '';
  copy = '';
  simulation = '';
  hi = false;
  mobile = false;
  compact = false;
  q = '';
  moduleFilter = '';
  status = '';
  planFilter = '';
  fold = new Set<string>();
  drag?: Menu;
  item?: Menu;
  editing = false;
  position = 1;
  iconQuery = '';
  category = '';
  preview?: Preview;
  history: Awaited<ReturnType<NavigationService['history']>> = [];
  snapshot?: Config;
  private request = 0;
  private destroy = inject(DestroyRef);
  constructor() {
    this.route.params.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.tab = params['tab'];
      this.item = undefined;
      this.q = this.moduleFilter = this.status = this.planFilter = '';
      this.fold.clear();
      if (this.data) this.update();
    });
    void this.load();
  }
  get title() {
    return this.tabs.find((t) => t[0] === this.tab)?.[1];
  }
  get schoolInfo() {
    return this.data?.schools.find((s) => s.id === this.school);
  }
  get roles() {
    return this.data?.roles.filter((r) => r.schoolId === this.school) ?? [];
  }
  get draft(): Config {
    if (!this.data) throw Error('Loading');
    const { revision, menus, policy } = this.data;
    return { revision, menus, policy };
  }
  get dirty() {
    return !!this.data && JSON.stringify(this.original) !== JSON.stringify(this.draft);
  }
  get stats() {
    const a = this.data!,
      m = a.menus.filter((x) => !x.archived);
    return [
      ['Total menus', m.length],
      ['Parents', m.filter((x) => !x.parent).length],
      ['Children', m.filter((x) => x.parent).length],
      ['Active', m.filter((x) => x.enabled).length],
      ['Disabled', m.filter((x) => !x.enabled).length],
      ['Modules', new Set(m.map((x) => x.module).filter(Boolean)).size],
      ['Plans', a.plans.length],
      [
        'School overrides',
        m.reduce((n, x) => n + Object.keys(x.overrides).length, 0) +
          Object.values(a.policy.schools).reduce((n, x) => n + Object.keys(x).length, 0),
      ],
      [
        'Missing routes',
        m.filter((x) => x.type === 'ROUTE' && !a.routes.some((r) => r.key === x.route)).length,
      ],
      ['Missing Hindi', m.filter((x) => !x.hindi).length],
    ];
  }
  async load() {
    try {
      this.data = await this.service.load();
      this.original = structuredClone(this.draft);
      this.school = this.route.snapshot.queryParams['school'] || this.data.schools[0]?.id;
      this.plan = this.data.plans[0]?.id;
      this.selectSchool();
    } catch {
      this.error = 'Unable to load navigation.';
    } finally {
      this.cd.markForCheck();
    }
  }
  selectSchool() {
    this.role = this.roles.find((x) => x.code === 'SCHOOL_ADMIN')?.id || this.roles[0]?.id || '';
    this.simulation = '';
    this.update();
  }
  update() {
    this.message = '';
    this.error = '';
    this.preview = undefined;
    void this.refresh();
  }
  async refresh() {
    const req = ++this.request;
    this.preview = undefined;
    try {
      if (this.tab === 'history') this.history = await this.service.history();
      if (['preview', 'schools', 'roles', 'plans'].includes(this.tab) && this.role) {
        const result = await this.service.preview(
          this.draft,
          this.school,
          this.role,
          this.tab === 'plans' ? this.plan : this.tab === 'preview' ? this.simulation : '',
        );
        if (req === this.request) {
          this.preview = result;
          this.visible.clear();
          const visit = (nodes: Preview['tree']) => {
            for (const node of nodes) {
              this.visible.add(node.key);
              visit(node.children);
            }
          };
          visit(result.tree);
        }
      }
    } catch {
      if (req === this.request) this.error = 'Preview or history unavailable. Check the draft and selection.';
    } finally {
      this.cd.markForCheck();
    }
  }
  async inspect(rev: number) {
    try {
      this.snapshot = (await this.service.snapshot(rev))[0].snapshot;
    } finally {
      this.cd.markForCheck();
    }
  }
  get menus() {
    return this.data?.menus ?? [];
  }
  siblings(key: string) {
    return this.menus.filter((m) => m.parent === key);
  }
  rows(parent = '', depth = 0): { m: Menu; depth: number; order: number }[] {
    return this.siblings(parent).flatMap((m, i) => {
      const hit =
        [m.key, m.label, m.hindi, m.route].join(' ').toLowerCase().includes(this.q.toLowerCase()) &&
        (!this.moduleFilter || m.module === this.moduleFilter) &&
        (this.status ? this.status === (m.archived ? 'Archived' : m.enabled ? 'Active' : 'Disabled') : !m.archived) &&
        (!this.planFilter || !m.plans.length || m.plans.includes(this.planFilter));
      return [
        ...(hit ? [{ m, depth, order: i + 1 }] : []),
        ...(this.fold.has(m.key) ? [] : this.rows(m.key, depth + 1)),
      ];
    });
  }
  groups() {
    return this.menus.filter((m) => m.type === 'GROUP' && !m.archived);
  }
  toggle(m: Menu) {
    if (this.fold.has(m.key)) this.fold.delete(m.key);
    else this.fold.add(m.key);
  }
  collapse() {
    this.fold = new Set(this.groups().map((m) => m.key));
  }
  edit(m?: Menu, parent = '') {
    this.error = '';
    this.editing = !!m;
    this.iconQuery = this.category = '';
    this.position = m ? this.siblings(m.parent).indexOf(m) + 1 : this.siblings(parent).length + 1;
    this.item = m
      ? structuredClone(m)
      : {
          key: '',
          parent,
          label: '',
          hindi: '',
          description: '',
          descriptionHi: '',
          type: parent ? 'ROUTE' : 'GROUP',
          icon: 'grid',
          route: '',
          module: '',
          permissions: [],
          plans: [],
          schools: [],
          roles: [],
          overrides: {},
          enabled: true,
          show: true,
          expanded: false,
          archived: false,
          badge: '',
          color: 'blue',
        };
  }
  get icons() {
    return this.data!.icons.filter(
      (i) =>
        i.includes(this.iconQuery.toLowerCase()) &&
        (!this.category ||
          (this.category === 'frequent' && this.menus.filter((m) => m.icon === i).length > 1) ||
          (this.category === 'people' && /people|person/.test(i)) ||
          (this.category === 'education' && /book|calendar|award|mortar|building/.test(i))),
    );
  }
  get routeInfo() {
    return this.data?.routes.find((r) => r.key === this.item?.route);
  }
  place(m: Menu, parent: string, index: number) {
    const old = this.menus.find((x) => x.key === m.key);
    if (old && old.type === 'GROUP' && m.type !== 'GROUP' && this.siblings(m.key).length) {
      this.error = 'Move children first.';
      return;
    }
    const list = this.menus.filter((x) => x.key !== m.key);
    list.push({ ...m, parent });
    for (const x of list) {
      let p = x.parent;
      for (let n = 1; p; n++) {
        const a = list.find((i) => i.key === p);
        if (!a || a.type !== 'GROUP' || n >= 3) {
          this.error = 'Choose a valid parent within three levels.';
          return;
        }
        p = a.parent;
      }
    }
    list.pop();
    const target = list.filter((x) => x.parent === parent)[Math.max(0, index)];
    list.splice(target ? list.indexOf(target) : list.length, 0, { ...m, parent });
    this.data!.menus = list;
    this.item = undefined;
    this.update();
  }
  apply(m: Menu) {
    if (
      !/^[a-z][a-z0-9.-]{0,79}$/.test(m.key) ||
      (!this.editing && this.menus.some((x) => x.key === m.key)) ||
      (m.type !== 'DIVIDER' && (!m.label.trim() || !m.hindi.trim())) ||
      (m.type === 'ROUTE' && !this.routeInfo)
    ) {
      this.error = 'Use a unique lowercase key, both labels and a registered route.';
      return;
    }
    if (m.type !== 'ROUTE') m.route = '';
    this.place(m, m.parent, this.position - 1);
  }
  drop(e: DragEvent, parent: string, index: number) {
    e.preventDefault();
    e.stopPropagation();
    if (this.drag) this.place(this.drag, parent, index);
    this.drag = undefined;
  }
  archive(m: Menu, state: boolean) {
    m.archived = state;
    this.siblings(m.key).forEach((x) => this.archive(x, state));
  }
  reset() {
    if (this.original) {
      Object.assign(this.data!, structuredClone(this.original));
      this.item = undefined;
      this.update();
    }
  }
  async save() {
    if (this.busy) return;
    if (!this.reason.trim()) {
      this.error = 'Enter a reason for this revision.';
      return;
    }
    this.message = '';
    this.error = '';
    this.busy = true;
    try {
      const result = await this.service.save(this.draft, this.reason);
      Object.assign(this.data!, result);
      this.original = structuredClone(this.draft);
      this.reason = '';
      this.update();
      this.message = 'Saved revision ' + result.revision;
    } catch (e) {
      this.error = String(
        (e as { error?: { message?: string } }).error?.message ||
          'Save failed. Check configuration.',
      );
    } finally {
      this.busy = false;
      this.cd.markForCheck();
    }
  }
  state(m: Menu) {
    return this.tab === 'plans' ? m.plans : this.tab === 'roles' ? m.roles : m.schools;
  }
  get target() {
    return this.tab === 'plans' ? this.plan : this.role;
  }
  mapped(m: Menu, id = this.target) {
    const a = this.state(m);
    return !a.length || a.includes(id);
  }
  assign(m: Menu, yes: boolean) {
    const a = this.state(m),
      ids = new Set(
        a.length
          ? a
          : (this.tab === 'plans' ? this.data!.plans : this.data!.roles).map((x) => x.id),
      );
    if (yes) ids.add(this.target);
    else ids.delete(this.target);
    if (!ids.size) {
      this.error = 'Disable the menu globally to remove the last assignment.';
      return;
    }
    a.splice(0, a.length, ...ids);
  }
  bulk(yes: boolean) {
    for (const { m } of this.rows()) this.assign(m, this.copy ? this.mapped(m, this.copy) : yes);
    if (this.copy)
      this.draft.policy.plans[this.plan] = [...(this.draft.policy.plans[this.copy] || [])];
    this.copy = '';
    void this.refresh();
  }
  get currentPlan() {
    return (
      this.data?.plans.find((p) => p.id === this.schoolInfo?.subscription?.planId)?.name ||
      'No subscription'
    );
  }
  assignment(k: string) {
    if (k === 'website') return 'Built-in';
    const module = this.schoolInfo?.modules.find((m) => m.moduleCode === k);
    return module?.enabled ? 'Assigned' : module ? 'Disabled' : 'Unassigned';
  }
  get excluded() {
    return this.draft.policy.plans[this.plan] || [];
  }
  modulePlan(k: string, on: boolean) {
    this.draft.policy.plans[this.plan] = on
      ? this.excluded.filter((x) => x !== k)
      : [...this.excluded, k];
    void this.refresh();
  }
  override(map: Record<string, 'ALLOW' | 'DENY'>, key: string, value: string) {
    if (value === 'ALLOW' || value === 'DENY') map[key] = value;
    else delete map[key];
    void this.refresh();
  }
  schoolModule(k: string, value: string) {
    const a = this.draft.policy.schools;
    this.override((a[this.school] ??= {}), k, value);
  }
  restore() {
    delete this.draft.policy.schools[this.school];
    for (const m of this.menus) delete m.overrides[this.school];
    void this.refresh();
  }
}
