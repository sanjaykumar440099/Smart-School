import { describe, it, expect } from "vitest";
import { paths, icons } from "./registry";
describe("School navigation allowlists", () => {
  it("maps the approved tools to internal routes", () => {
    expect(paths.get("website.menus")).toBe("website/menus");
    expect(paths.get("academics.academic-years")).toBe(
      "academics/academic-years",
    );
    for (const path of paths.values())
      expect(path).toMatch(/^[a-z-]+(\/[a-z-]+)*$/);
  });
  it("does not accept unregistered URLs or unsafe markup", () => {
    expect(paths.has("https://example.org")).toBe(false);
    expect(icons.has("<svg>")).toBe(false);
  });
});
