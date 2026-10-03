import { describe, expect, it } from "vitest";
import { qtyData, taskData } from "@/lib/task";

describe("taskData: status and progress stay consistent", () => {
  it("NOT_STARTED is always 0%", () => expect(taskData("NOT_STARTED", 40).progress).toBe(0));
  it("COMPLETED and VERIFIED are always 100% and stamped done", () => {
    for (const s of ["COMPLETED", "VERIFIED"] as const) {
      const r = taskData(s, 20);
      expect(r.progress).toBe(100);
      expect(r.completedAt).toBeInstanceOf(Date);
    }
  });
  it("keeps the original completion time when re-saved", () => {
    const at = new Date("2026-01-01");
    expect(taskData("COMPLETED", 100, { progress: 100, completedAt: at }).completedAt).toBe(at);
  });
  it("IN_PROGRESS clamps to 10-90 so it never looks done or untouched", () => {
    expect(taskData("IN_PROGRESS", 0).progress).toBe(10);
    expect(taskData("IN_PROGRESS", 100).progress).toBe(90);
    expect(taskData("IN_PROGRESS", 45.6).progress).toBe(46);
  });
  it("moving back out of done clears completedAt", () => {
    expect(taskData("IN_PROGRESS", 50, { progress: 100, completedAt: new Date() }).completedAt).toBeNull();
  });
});

describe("qtyData: progress follows quantity done", () => {
  const open = { status: "NOT_STARTED" as const, completedAt: null };
  it("starts the task on the first quantity", () => expect(qtyData(100, 10, open)).toMatchObject({ status: "IN_PROGRESS", progress: 10 }));
  it("completes at the full quantity", () => expect(qtyData(100, 100, open)).toMatchObject({ status: "COMPLETED", progress: 100 }));
  it("clamps over- and under-entry", () => {
    expect(qtyData(100, 250, open).quantityDone).toBe(100);
    expect(qtyData(100, -5, open).quantityDone).toBe(0);
  });
  it("never downgrades VERIFIED when the quantity stays full", () => expect(qtyData(10, 10, { status: "VERIFIED", completedAt: new Date() }).status).toBe("VERIFIED"));
  it("reopens a finished task if quantity drops to zero", () => expect(qtyData(10, 0, { status: "COMPLETED", completedAt: new Date() })).toMatchObject({ status: "NOT_STARTED", completedAt: null }));
});
