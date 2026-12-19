import { it, expect } from "vitest";
import { reflectComponentType } from "@angular/core";
import { MenuGroupComponent } from "./menu-group.component";
it("exposes the menu-group accessibility host", () =>
  expect(reflectComponentType(MenuGroupComponent)?.selector).toBe(
    "button[schoolGroup]",
  ));
