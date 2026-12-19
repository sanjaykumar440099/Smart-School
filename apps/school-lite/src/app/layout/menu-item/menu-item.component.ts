import { Component, input } from "@angular/core";
import type { NavNode } from "../../core/navigation/models";

@Component({
  selector: "a[schoolItem]",
  imports: [],
  templateUrl: "./menu-item.component.html",
  styleUrl: "./menu-item.component.scss",
})
export class MenuItemComponent {
  node = input.required<NavNode>();
  text = input.required<string>();
}
