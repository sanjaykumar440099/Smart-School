import { Component, DOCUMENT, inject, input, output } from "@angular/core";
import { RouterLink, RouterLinkActive } from "@angular/router";
import { TranslatePipe } from "@ngx-translate/core";
import type { NavNode } from "../../core/navigation/models";

@Component({
  selector: "div[schoolProfile]",
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: "./profile-menu.component.html",
  styleUrl: "./profile-menu.component.scss",
})
export class ProfileMenuComponent {
  readonly domain = inject(DOCUMENT).location.hostname;
  readonly userName = input.required<string>();
  readonly userRole = input.required<string>();
  readonly userInitials = input.required<string>();
  readonly schoolName = input.required<string>();
  readonly links = input.required<{ node: NavNode; label: string; url: string }[]>();
  readonly dismiss = output<void>();
  readonly signOut = output<void>();
}
