import { describe, expect, it, vi } from "vitest";

// access.ts imports the database, session and Next helpers; the functions under test are pure, so stub those out.
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/auth", () => ({ getUser: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));

import { assertCap, capsOf, docScope, hasCap, hasFinanceAccess, issueScope, photoScope, projectScope, taskScope } from "@/lib/access";
import type { SessionUser } from "@/lib/auth";

const user = (role: string, extra: Record<string, unknown> = {}) => ({ id: "u1", companyId: "c1", role, customRole: null, ...extra }) as unknown as SessionUser;

describe("tenant isolation: every scope carries the company", () => {
  for (const role of ["DIRECTOR", "PROJECT_MANAGER", "ACCOUNTANT", "SITE_ENGINEER", "SITE_SUPERVISOR", "CONTRACTOR"]) {
    it(`${role}`, () => {
      const u = user(role);
      expect(projectScope(u).companyId).toBe("c1");
      expect(taskScope(u).companyId).toBe("c1");
      expect(issueScope(u).companyId).toBe("c1");
      expect(photoScope(u).companyId).toBe("c1");
      expect(docScope(u).companyId).toBe("c1");
    });
  }
});

describe("who sees which projects and tasks", () => {
  it("director and accountant see the whole company", () => {
    expect(projectScope(user("DIRECTOR"))).toEqual({ companyId: "c1" });
    expect(projectScope(user("ACCOUNTANT"))).toEqual({ companyId: "c1" });
  });
  it("everyone else is limited to projects they are a member of", () => {
    for (const r of ["PROJECT_MANAGER", "SITE_ENGINEER", "SITE_SUPERVISOR", "CONTRACTOR"]) expect(projectScope(user(r)).members).toEqual({ some: { userId: "u1" } });
  });
  it("supervisors and contractors see only tasks assigned to them", () => {
    expect(taskScope(user("SITE_SUPERVISOR")).assigneeId).toBe("u1");
    expect(taskScope(user("CONTRACTOR")).assigneeId).toBe("u1");
    expect(taskScope(user("SITE_ENGINEER")).assigneeId).toBeUndefined();
  });
  it("contractors see only their own photos", () => {
    expect(photoScope(user("CONTRACTOR")).userId).toBe("u1");
    expect(photoScope(user("SITE_SUPERVISOR")).userId).toBeUndefined();
  });
  it("document audience narrows with distance from the company", () => {
    expect(docScope(user("DIRECTOR")).audience).toBeUndefined();
    expect(docScope(user("SITE_SUPERVISOR")).audience).toEqual({ in: ["PROJECT", "EXTERNAL"] });
    expect(docScope(user("CONTRACTOR")).audience).toEqual({ in: ["EXTERNAL"] });
  });
});

describe("capabilities", () => {
  it("director holds every capability, supervisor only site activity", () => {
    expect(hasCap(user("DIRECTOR"), "approve_expenses")).toBe(true);
    expect([...capsOf(user("SITE_SUPERVISOR"))]).toEqual(["record_site_activity"]);
  });
  it("a custom role replaces the defaults rather than adding to them", () => {
    const u = user("PROJECT_MANAGER", { customRole: { permissions: ["approve_expenses"] } });
    expect(hasCap(u, "approve_expenses")).toBe(true);
    expect(hasCap(u, "manage_operations")).toBe(false);
  });
  it("ignores unknown permission names in a custom role", () => {
    expect(capsOf(user("ACCOUNTANT", { customRole: { permissions: ["bogus", "manage_budget"] } }))).toEqual(new Set(["manage_budget"]));
  });
  it("assertCap throws a readable error", () => expect(() => assertCap(user("SITE_SUPERVISOR"), "approve_expenses")).toThrow(/Approve expenses/));
  it("finance access follows the finance capabilities", () => {
    expect(hasFinanceAccess(user("ACCOUNTANT"))).toBe(true);
    expect(hasFinanceAccess(user("SITE_ENGINEER"))).toBe(false);
  });
});
