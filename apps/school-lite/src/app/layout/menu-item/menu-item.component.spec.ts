import { it, expect } from "vitest";
import { reflectComponentType } from "@angular/core";
import { MenuItemComponent } from "./menu-item.component";
it("exposes the menu-item accessibility host", () =>
  expect(reflectComponentType(MenuItemComponent)?.selector).toBe(
    "a[schoolItem]",
  ));
