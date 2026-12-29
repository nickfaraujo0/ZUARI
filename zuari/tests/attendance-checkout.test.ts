import { describe, expect, it } from "vitest";
import { checkoutState, sessionAt } from "../src/lib/attendance-card";

const ist = (iso: string) => new Date(`${iso}+05:30`);
const today = ist("2026-12-24T00:00:00"), yesterday = ist("2026-12-23T00:00:00");
const card = { method: "CARD", status: "HALF", fullStatus: "PRESENT", outAt: null, date: today };

describe("morning and evening attendance", () => {
  it("opens on check-in in the morning and check-out from 1 pm", () => {
    expect(sessionAt(ist("2026-12-24T08:30:00"))).toBe("morning");
    expect(sessionAt(ist("2026-12-24T12:59:00"))).toBe("morning");
    expect(sessionAt(ist("2026-12-24T13:00:00"))).toBe("evening");
  });
  it("a full-day check-in waits for its check-out, and is flagged once the day is over", () => {
    expect(checkoutState(card, ist("2026-12-24T15:00:00"), today)).toBe("waiting");
    expect(checkoutState(card, ist("2026-12-24T20:30:00"), today)).toBe("overdue");
    expect(checkoutState({ ...card, date: yesterday }, ist("2026-12-24T09:00:00"), today)).toBe("overdue");
  });
  it("nothing to review once checked out, confirmed, marked from the list, or a half day by choice", () => {
    const now = ist("2026-12-24T21:00:00");
    expect(checkoutState({ ...card, outAt: now, status: "PRESENT", fullStatus: null }, now, today)).toBeNull();
    expect(checkoutState({ ...card, status: "PRESENT", fullStatus: null }, now, today)).toBeNull();
    expect(checkoutState({ ...card, method: "MANUAL" }, now, today)).toBeNull();
    expect(checkoutState({ ...card, fullStatus: null }, now, today)).toBeNull();
  });
});
