import { it, expect } from "vitest";
import { reflectComponentType } from "@angular/core";
import { MenuTreeComponent } from "./menu-tree.component";
it("exposes the menu-tree accessibility host", () =>
  expect(reflectComponentType(MenuTreeComponent)?.selector).toBe(
    "nav[schoolTree]",
  ));
