import { Component, input } from "@angular/core";
import type { NavNode } from "../../core/navigation/models";

@Component({
  selector: "button[schoolGroup]",
  imports: [],
  templateUrl: "./menu-group.component.html",
  styleUrl: "./menu-group.component.scss",
})
export class MenuGroupComponent {
  node = input.required<NavNode>();
  text = input.required<string>();
}
