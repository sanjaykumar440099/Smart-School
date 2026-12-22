import { describe, expect, it } from "vitest";
import { isDue } from "./admissions.component";
const lead = {
  id: "1",
  name: "Test",
  source: "WEBSITE",
  phone: "",
  email: "",
  message: "",
  remarks: "",
  status: "FOLLOW_UP",
  followUp: "2026-12-20T00:00:00Z",
};
describe("Admission follow-ups", () => {
  it("includes overdue and same-day enquiries", () => {
    expect(isDue(lead, "2026-12-20")).toBe(true);
    expect(isDue(lead, "2026-12-21")).toBe(true);
  });
  it("excludes future, unscheduled and admitted records", () => {
    expect(isDue(lead, "2026-12-19")).toBe(false);
    expect(isDue({ ...lead, followUp: null }, "2026-12-20")).toBe(false);
    expect(isDue({ ...lead, status: "ADMITTED" }, "2026-12-20")).toBe(false);
  });
});
