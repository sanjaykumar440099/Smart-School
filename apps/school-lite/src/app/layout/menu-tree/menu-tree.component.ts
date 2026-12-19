import { Component, input, inject, signal, output } from "@angular/core";
import type { NavNode } from "../../core/navigation/models";
import { SidebarService } from "../../core/navigation/sidebar.service";
import { paths } from "../../core/navigation/registry";
import { Router, RouterLink } from "@angular/router";
import { NgTemplateOutlet } from "@angular/common";
import { MenuItemComponent } from "../menu-item/menu-item.component";
import { MenuGroupComponent } from "../menu-group/menu-group.component";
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
  readonly states = signal<Record<string, boolean>>({});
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
    return this.states()[m.key] ?? (this.active(m) || m.expanded);
  }
  toggle(m: NavNode) {
    const next = !this.expanded() || !this.open(m);
    this.expand.emit();
    this.states.update((v) => ({ ...v, [m.key]: next }));
  }
}
