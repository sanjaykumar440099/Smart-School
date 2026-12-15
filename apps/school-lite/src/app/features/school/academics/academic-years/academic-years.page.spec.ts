import { reflectComponentType } from "@angular/core";
import { describe, expect, it } from "vitest";
import { AcademicYearsPage } from "./academic-years.page";

describe("AcademicYearsPage", () => {
  it("is registered as a standalone Angular component", () => {
    expect(reflectComponentType(AcademicYearsPage)?.isStandalone).toBe(true);
  });

  it("uses the school academic-year selector", () => {
    const metadata = reflectComponentType(AcademicYearsPage);
    expect(metadata?.selector).toBe("app-academic-years-page");
  });
});
