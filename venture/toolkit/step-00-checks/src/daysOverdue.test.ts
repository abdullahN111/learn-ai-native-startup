import { describe, it, expect } from "vitest";
import { daysOverdue } from "./daysOverdue";

describe("daysOverdue", () => {
  it("returns 0 when bill is due today or in the future", () => {
    expect(daysOverdue("2026-12-09", "2026-12-09")).toBe(0);
    expect(daysOverdue("2026-12-15", "2026-12-09")).toBe(0);
  });

  it("returns exact whole days when bill is past due", () => {
    expect(daysOverdue("2026-12-01", "2026-12-09")).toBe(8);
  });

  it("throws on malformed or impossible calendar dates", () => {
    expect(() => daysOverdue("2026-02-30", "2026-12-09")).toThrow("Invalid date");
    expect(() => daysOverdue("not-a-date", "2026-12-09")).toThrow("Invalid date");
  });
});
