import { expect, it } from "vitest";
import { localDate } from "./result-settings";
it("preserves local publication time across an ISO round trip", () => {
  const s = "2026-08-03T09:30";
  expect(localDate(new Date(s).toISOString())).toBe(s);
  expect(localDate("")).toBe("");
});
