import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/db", () => ({ prisma: {} }));
import { MAX_DAYS, avgTime, resolveRange } from "@/lib/attendance-report";
import { toInputDate } from "@/lib/utils";

describe("attendance report range", () => {
  it("defaults to the last 30 days ending today", () => {
    const r = resolveRange({});
    expect(r.period).toBe("30d");
    expect(r.days).toHaveLength(30);
  });
  it("last month runs from its 1st to its last day", () => {
    const r = resolveRange({ period: "last-month" });
    expect(toInputDate(r.from).slice(8)).toBe("01");
    expect(toInputDate(r.from).slice(0, 7)).toBe(toInputDate(r.to).slice(0, 7));
    expect(toInputDate(new Date(r.to.getTime() + 864e5)).slice(8)).toBe("01");
  });
  it("custom ranges are clamped to the maximum length", () => {
    const r = resolveRange({ from: "2020-01-01", to: "2020-12-31" });
    expect(r.period).toBe("custom");
    expect(r.days).toHaveLength(MAX_DAYS);
    expect(toInputDate(r.to)).toBe("2020-12-31");
  });
  it("formats an average check-in time", () => {
    expect(avgTime([8 * 60, 8 * 60 + 30])).toBe("8:15 am");
    expect(avgTime([])).toBeNull();
  });
});
