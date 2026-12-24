import { describe, expect, it } from "vitest";
import { canSwitch } from "../src/lib/switching";

describe("role switcher", () => {
  it("is offered to Directors, people with several roles, and anyone currently viewing as someone", () => {
    expect(canSwitch({ roles: ["DIRECTOR"], viewer: null })).toBe(true);
    expect(canSwitch({ roles: ["ACCOUNTANT", "SITE_ENGINEER"], viewer: null })).toBe(true);
    expect(canSwitch({ roles: ["SITE_ENGINEER"], viewer: { id: "d", name: "Director" } })).toBe(true);
  });
  it("is hidden from someone with a single non-Director role", () => {
    expect(canSwitch({ roles: ["SITE_ENGINEER"], viewer: null })).toBe(false);
    expect(canSwitch({ roles: ["ACCOUNTANT"], viewer: null })).toBe(false);
  });
});
