import { confirmAction } from '../../../../core/feedback/admin-alerts';
import { TranslateService } from '@ngx-translate/core';
import { Component, inject, signal, ChangeDetectorRef } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LayoutService } from '../services/layout.service';
import { LanguageService } from '../../../../core/i18n/language.service';
import { WebsiteView } from '../../../public-website/shared/site';
import { Spec, Block, Design, Content } from '../../../public-website/models/site';
import { environment } from '../../../../../environments/environment';
const blank = (): Design => ({ schemaVersion: 1, pages: [{ slug: 'home', blocks: [] }] });
@Component({
  imports: [NgTemplateOutlet, FormsModule, WebsiteView, RouterLink],
  templateUrl: './editor.html',
  styleUrl: './editor.scss',
})
export class Builder {
  private i18n = inject(TranslateService);
  label(k: string) {
    const value = this.i18n.instant('BUILDER.' + k);
    return value.startsWith('BUILDER.') ? k : value;
  }
  api = inject(LayoutService);
  lang = inject(LanguageService);
  cd = inject(ChangeDetectorRef);
  t = (en: string, hi: string) => (this.lang.currentLanguage() === 'hi' ? hi : en);
  nav = [
    ['Dashboard', 'डैशबोर्ड'],
    ['Component Library', 'घटक संग्रह'],
    ['Layout Library', 'लेआउट संग्रह'],
    ['Create Layout', 'लेआउट बनाएँ'],
    ['School Websites', 'विद्यालय वेबसाइटें'],
    ['Media Library', 'मीडिया संग्रह'],
    ['Version History', 'संस्करण इतिहास'],
  ];
  private readonly requestedLayout = inject(ActivatedRoute).snapshot.queryParamMap.get('layout');
  school = inject(ActivatedRoute).snapshot.queryParamMap.get('school') || '';
  tab = this.school ? 4 : 0;
  editingSchool = false;
  specs: Spec[] = [];
  private componentVersions: Spec[] = [];
  schools: any[] = [];
  layouts: any[] = [];
  info: any;
  sample?: Content;
  host = '';
  current: any;
  name = '';
  page = 0;
  slug = '';
  design = blank();
  chosen?: Block;
  past: Design[] = [];
  future: Design[] = [];
  busy = signal(false);
  message = signal('');
  query = '';
  category = '';
  width = 1440;
  preview = false;
  favorites: string[] = JSON.parse(localStorage.getItem('builder-stars') || '[]');
  recent: string[] = [];
  widths = ['100', '50/50', '34/33/33', '25/25/25/25', '30/70', '40/60', '60/40', '70/30'];
  ratio = '50/50';
  versions: any[] = [];
  media = (id: string) =>
    environment.apiUrl +
    '/public/website/media/' +
    id +
    '?tenantHost=' +
    encodeURIComponent(this.host);
  get categories() {
    return [...new Set(this.specs.map((s) => s.category))];
  }
  get filtered() {
    return this.specs.filter(
      (x) =>
        (!this.category ||
          this.category === x.category ||
          (this.category === 'stars' && this.favorites.includes(x.key)) ||
          (this.category === 'recent' && this.recent.includes(x.key))) &&
        (x.name + x.hi + x.key).toLowerCase().includes(this.query.toLowerCase()),
    );
  }
  get blocks() {
    return this.design.pages[this.page].blocks;
  }
  get images() {
    return [
      ...new Set(
        [...(this.sample?.lists['media'] || []), ...(this.sample?.lists['banners'] || [])]
          .map((x) => x['image'])
          .filter(Boolean),
      ),
    ];
  }
  get fields() {
    return (
      this.componentVersions.find(
        (x) => x.key === this.chosen?.key && x.version === this.chosen?.version,
      )?.fields ?? []
    );
  }
  get rules() {
    const spec = this.componentVersions.find(
      (x) => x.key === this.chosen?.key && x.version === this.chosen?.version,
    );
    return Object.entries(spec?.style ?? this.specs[0]?.style ?? {}).map(([key, v]) => ({
      key,
      max: typeof v === 'number' ? v : 0,
      values: Array.isArray(v) ? v : [],
    }));
  }
  constructor() {
    void this.run(async () => {
      this.componentVersions = await this.api.call('components?versions=all');
      // New blocks use the newest version. Saved blocks keep their version and field policy.
      const latest = new Map<string, Spec>();
      for (const spec of this.componentVersions) {
        if (spec.version > (latest.get(spec.key)?.version ?? 0)) latest.set(spec.key, spec);
      }
      this.specs = [...latest.values()];
      await this.refresh();
      if(this.school) this.school = this.schools.find(s=>s.slug===this.school)?.id ?? this.school;
      this.school ||= this.schools.find((x) => x.website?.publishedAt)?.id || this.schools[0]?.id;
      if (this.school) await this.loadSchool();
      if (this.requestedLayout) {
        const matches = this.layouts.filter(l => this.layoutKey(l.name) === this.requestedLayout);
        if (matches.length === 1) this.open(matches[0]);
        else this.tab = 2;
      } else if (this.tab === 4 && this.schoolDesign) {
        this.editSchool();
      }
    });
  }
  async run(fn: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    try {
      await fn();
    } catch (e: any) {
      this.message.set(e.error?.message || e.message || this.t('Request failed', 'अनुरोध विफल'));
    } finally {
      this.busy.set(false);
      this.cd.markForCheck();
    }
  }
  async refresh() {
    [this.layouts, this.schools] = await Promise.all([
      this.api.call('layouts'),
      this.api.call('schools'),
    ]);
  }
  get path() {
    return 'schools/' + this.school + '/website-layout';
  }
  async loadSchool() {
    this.info = await this.api.call(this.path);
    this.host = this.info.domains[0]?.hostname || '';
    this.sample = (await this.api.call(this.path + '/preview', 'POST')).content;
  }
  get schoolDesign(): Design | undefined {
    return this.info?.website?.draftDesign ?? this.info?.website?.liveDesign;
  }
  editSchool() {
    if (!this.schoolDesign) return;
    this.open(null, this.schoolDesign);
    this.editingSchool = true;
    this.name = (this.info.name + ' · ' + this.t('Website', 'वेबसाइट')).slice(0, 100);
    this.chosen = this.blocks[0];
  }
  schoolChanged() {
    this.editingSchool = false;
    this.info = null;
    this.sample = undefined;
    void this.run(() => this.loadSchool());
  }
  open(l?: any, d?: Design) {
    this.editingSchool = false;
    this.versions = [];
    this.current = l;
    this.name = l?.name || this.t('Untitled website', 'नई वेबसाइट');
    this.design = structuredClone(d ?? l?.versions[0].design ?? blank());
    this.saved = l && !d ? JSON.stringify([l.name,this.design]) : '';
    this.chosen = undefined;
    this.page = 0;
    this.past = [];
    this.future = [];
    this.preview = false;
    this.tab = 3;
    this.message.set('');
  }
  go(i: number) {
    if (i === this.tab || this.busy()) return;
    if (i === 3) this.open();
    else this.tab = i;
  }
  star(key: string) {
    this.favorites = this.favorites.includes(key)
      ? this.favorites.filter((x) => x !== key)
      : [...this.favorites, key];
    localStorage.setItem('builder-stars', JSON.stringify(this.favorites));
  }
  before() {
    this.past.push(structuredClone(this.design));
    if (this.past.length > 50) this.past.shift();
    this.future = [];
  }
  changed() {
    const id = this.chosen?.id;
    this.design = structuredClone(this.design);
    this.chosen = this.find(id)?.node;
    this.message.set('');
    this.cache();
  }
  cache() {
    sessionStorage.setItem(
      'website-work',
      JSON.stringify({ design: this.design, name: this.name }),
    );
  }
  recover() {
    const c = JSON.parse(sessionStorage.getItem('website-work') || 'null');
    if (c) {
      this.open(null, c.design);
      this.name = c.name;
    }
  }
  hasRecovery() {
    return !!sessionStorage.getItem('website-work');
  }
  undo(back = true) {
    const a = back ? this.past : this.future,
      b = back ? this.future : this.past;
    if (a.length) {
      b.push(this.design);
      this.design = a.pop()!;
      this.page = 0;
      this.chosen = undefined;
      this.cache();
    }
  }
  find(id?: string, list = this.blocks): { node: Block; list: Block[]; index: number } | undefined {
    for (const [index, node] of list.entries()) {
      if (node.id === id) return { node, list, index };
      for (const c of node.columns || []) {
        const found = this.find(id, c);
        if (found) return found;
      }
    }
    return undefined;
  }
  create(key: string): Block {
    const widths = this.ratio.split('/').map(Number);
    return {
      key,
      id: crypto.randomUUID(),
      version: this.specs.find((x) => x.key === key)?.version ?? 1,
      style: { ...this.specs.find((x) => x.key === key)?.defaultConfig },
      locked: false,
      editable: [...(this.specs.find((x) => x.key === key)?.fields || [])],
      hide: [],
      ...(key === 'row' ? { widths, columns: widths.map(() => []) } : {}),
    };
  }
  drag(e: DragEvent, key: string) {
    e.dataTransfer?.setData('text/plain', key);
  }
  drop(e: { event: DragEvent; list: Block[]; index: number }) {
    this.insert(e.event.dataTransfer?.getData('text/plain') || '', e.list, e.index);
  }
  insert(key: string, list = this.blocks, index = list.length) {
    const moved = key.startsWith('move:') ? this.find(key.slice(5)) : undefined;
    if (!moved && key !== 'row' && !this.specs.some((x) => x.key === key)) return;
    if (moved) {
      const inside = (n: Block): boolean => !!n.columns?.some((c) => c === list || c.some(inside));
      if (inside(moved.node)) return;
    }
    this.before();
    if (moved) {
      moved.list.splice(moved.index, 1);
      if (list === moved.list && index > moved.index) index--;
    }
    this.chosen = moved?.node ?? this.create(key);
    list.splice(index, 0, this.chosen);
    this.recent = [this.chosen.key, ...this.recent.filter((x) => x !== key)].slice(0, 10);
    this.changed();
  }
  action(op: string) {
    const f = this.find(this.chosen?.id);
    if (!f) return;
    this.before();
    if (op === 'remove') f.list.splice(f.index, 1);
    else if (op === 'copy') {
      const copy = structuredClone(f.node);
      const renew = (x: Block) => {
        x.id = crypto.randomUUID();
        x.columns?.flat().forEach(renew);
      };
      renew(copy);
      f.list.splice(f.index + 1, 0, copy);
      this.chosen = copy;
    } else {
      f.list.splice(f.index, 1);
      f.list.splice(Math.max(0, f.index + (op === 'up' ? -1 : 1)), 0, f.node);
    }
    this.changed();
  }
  set(key: string, value: any) {
    if (!this.chosen) return;
    this.before();
    if (value == null || value === '') delete this.chosen.style[key];
    else this.chosen.style[key] = value;
    this.changed();
  }
  toggle(k: 'hide' | 'editable', field: string) {
    const n = this.chosen!;
    this.before();
    n[k] = n[k].includes(field) ? n[k].filter((x) => x !== field) : [...n[k], field];
    this.changed();
  }
  lock() {
    this.before();
    this.chosen!.locked = !this.chosen!.locked;
    this.changed();
  }
  resize(v: string) {
    const widths = v.split('/').map(Number);
    if (
      widths.length !== this.chosen?.columns?.length ||
      widths.some((x) => !Number.isInteger(x) || x <= 0) ||
      widths.reduce((a, b) => a + b, 0) !== 100
    ) {
      this.message.set(this.t('Widths must total 100', 'चौड़ियों का योग 100 होना चाहिए'));
      return;
    }
    this.before();
    this.chosen.widths = widths;
    this.changed();
  }
  addPage() {
    if (!/^[a-z0-9-]+$/.test(this.slug) || this.design.pages.some((x) => x.slug === this.slug))
      return;
    this.before();
    this.page = this.design.pages.push({ slug: this.slug, blocks: [] }) - 1;
    this.slug = '';
    this.chosen = undefined;
    this.changed();
  }
  private saved = '';
  togglePremium() {
    if (this.design.category) delete this.design.category;
    else this.design.category = 'Premium';
    this.design = {...this.design};
  }
  layoutKey(name:string) {
    return name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'layout';
  }
  exportLayout() {
    const link = document.createElement('a');
    link.download = this.layoutKey(this.name) + '.json';
    link.href = URL.createObjectURL(new Blob([JSON.stringify(this.design,null,2)],{type:'application/json'}));
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  async save(copy = false) {
    const id = !copy && this.current?.id;
    const snapshot = JSON.stringify([this.name, this.design]);
    this.current = await this.api.call('layouts' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', {
      name: this.name,
      design: this.design,
      ...(id ? { revision: this.current.revision } : {}),
    });
    this.saved = snapshot;
    await this.refresh();
    if (!this.editingSchool || copy) this.message.set(this.t('Layout saved', 'लेआउट सहेजा गया'));
  }
  persist(copy = false) {
    void this.run(() => this.save(copy));
  }
  assign(versionId?: string) {
    void this.run(async () => {
      if (!versionId && (!this.current || this.saved !== JSON.stringify([this.name,this.design]))) await this.save();
      this.info = await this.api.call(this.path + (versionId ? '/restore' : '/assign'), 'POST', {
        versionId: versionId || this.current.versions[0].id,
        revision: this.info.website?.revision ?? 0,
      });
      await this.refresh();
      this.message.set(
        this.t(
          'Assigned to school draft. Live website unchanged.',
          'ड्राफ़्ट सौंपा गया। लाइव वेबसाइट अपरिवर्तित है।',
        ),
      );
    });
  }
  compare(v: any) {
    const summarize = (d: Design) => {
      const byId = new Map<string, string>();
      const visit = (n: Block, i: number) => {
        byId.set(n.id, JSON.stringify([i, n]));
        n.columns?.forEach((c) => c.forEach(visit));
      };
      d.pages.forEach((p) => p.blocks.forEach(visit));
      return byId;
    };
    const now = summarize(this.versions[0].design),
      then = summarize(v.design);
    return [...new Set([...now.keys(), ...then.keys()])].filter((k) => now.get(k) !== then.get(k))
      .length;
  }
  async manage(l: any, action: string) {
    if (action === 'archive' && !(await confirmAction(
      this.t('Archive this layout?', 'लेआउट संग्रहित करें?'), this.t('Archive', 'संग्रहित करें')
    ))) return;
    void this.run(async () => {
      const path = 'layouts/' + l.id;
      if (action === 'history') {
        this.current = l;
        this.versions = await this.api.call(path + '/versions');
        this.tab = 6;
        return;
      }
      if (action === 'copy') await this.api.call(path + '/duplicate', 'POST');
      else if (action === 'archive')
        await this.api.call(path, 'DELETE');
      await this.refresh();
    });
  }
}
