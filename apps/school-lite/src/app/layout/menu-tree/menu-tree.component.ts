import { preference } from "../../core/navigation/preferences";
import { SessionService } from "../../core/auth/session.service";
import { computed,Component, input, inject, signal, output } from "@angular/core";
import type { NavNode } from "../../core/navigation/models";
import { SidebarService } from "../../core/navigation/sidebar.service";
import { paths } from "../../core/navigation/registry";
import { Router, RouterLink } from "@angular/router";
import { NgTemplateOutlet } from "@angular/common";
import { MenuItemComponent } from "../menu-item/menu-item.component";
import { MenuGroupComponent } from "../menu-group/menu-group.component";
export function searchTree(nodes: NavNode[], term: string): NavNode[] {
  if (!term) return nodes;
  const result: NavNode[] = [];
  let header: NavNode | undefined;
  for (const n of nodes) {
    if (n.type === "SECTION_HEADER") { header = n; continue; }
    if (n.type === "DIVIDER") continue;
    const matched = [n.label,n.hindi].some(text => text.toLowerCase().includes(term));
    const children = matched ? n.children : searchTree(n.children, term);
    if (matched || children.length) {
      if (header) result.push(header);
      header = undefined;
      result.push({...n, children});
    }
  }
  return result;
}

@Component({
  selector: "nav[schoolTree]",
  imports: [
    RouterLink,
    NgTemplateOutlet,
    MenuItemComponent,
    MenuGroupComponent,
  ],
  templateUrl: "./menu-tree.component.html",
  styleUrl: "./menu-tree.component.scss",
})
export class MenuTreeComponent {
  language = input.required<string>();
  expanded = input.required<boolean>();
  expand = output<void>();
  follow = output<void>();
  readonly nav = inject(SidebarService);
  private router = inject(Router);
  items = input<NavNode[]>();
  query = input("");
  readonly filtered = computed(() => searchTree(this.items() ?? this.nav.data()?.tree ?? [], this.query().trim().toLowerCase()));
  private session = inject(SessionService).session();
  readonly states = preference<Record<string, boolean>>(
    ["school-nav",this.session?.schoolId,this.session?.userId,"groups"].join(":"),
    {}, (v): v is Record<string,boolean> => !!v && typeof v === "object" && !Array.isArray(v) && Object.values(v).every(b=>typeof b === "boolean")
  );
  private closedAt = signal<{key:string, navigation:number | undefined} | null>(null);
  label(m: NavNode) {
    return this.language() === "hi" && m.hindi ? m.hindi : m.label;
  }
  url(m: NavNode) {
    return "/school/" + paths.get(m.route);
  }
  selected = signal("");
  active(m: NavNode): boolean {
    if (!m.route) return m.children.some((c) => this.active(c));
    if (
      (
        this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ??
        this.router.url
      ).split(/[?#]/)[0] !== this.url(m)
    )
      return false;
    const find = (items: NavNode[]): string[] =>
      items.flatMap((n) => (n.route === m.route ? [n.key] : find(n.children)));
    const matches = find(this.nav.data()?.tree || []);
    return (
      m.key ===
      (matches.includes(this.selected()) ? this.selected() : matches[0])
    );
  }
  open(m: NavNode) {
    if (this.query().trim()) return true;
    if (this.active(m)) {
      const closed = this.closedAt();
      return closed?.key !== m.key || closed.navigation !== this.router.lastSuccessfulNavigation()?.id;
    }
    return this.states()[m.key] ?? m.expanded;
  }
  toggle(m: NavNode) {
    const next = !this.expanded() || !this.open(m);
    this.closedAt.set(next ? null : {key:m.key,navigation:this.router.lastSuccessfulNavigation()?.id});
    this.expand.emit();
    this.states.update((v) => ({ ...v, [m.key]: next }));
  }
}
