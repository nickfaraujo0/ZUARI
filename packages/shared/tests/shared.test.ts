import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { CAP_IDS, CAPABILITIES, DEFAULT_CAPS, ROLES, isCapability, loginRequest, loginResponse, moduleList, refreshResponse, task } from "../src";

describe("permissions catalogue", () => {
  it("has unique capability ids", () => expect(new Set(CAP_IDS).size).toBe(CAPABILITIES.length));
  it("every role has defaults and they only name real capabilities", () => {
    for (const r of ROLES) {
      expect(DEFAULT_CAPS[r], r).toBeDefined();
      for (const c of DEFAULT_CAPS[r]) expect(isCapability(c), `${r}:${c}`).toBe(true);
    }
  });
  it("the director holds everything", () => expect(new Set(DEFAULT_CAPS.DIRECTOR)).toEqual(new Set(CAP_IDS)));
  it("site roles cannot approve or touch finance", () => {
    for (const r of ["SITE_ENGINEER", "SITE_SUPERVISOR", "CONTRACTOR"] as const)
      expect(DEFAULT_CAPS[r].filter((c) => /approve|certify|expenses|payments|budget/.test(c)), r).toEqual([]);
  });
});

describe("api contract", () => {
  it("login request trims the email and rejects blanks", () => {
    expect(loginRequest.parse({ email: "  a@b.co ", password: "x" }).email).toBe("a@b.co");
    expect(loginRequest.safeParse({ email: "", password: "x" }).success).toBe(false);
    expect(loginRequest.safeParse({ email: "a@b.co" }).success).toBe(false);
  });
  it("login response carries the token and the profile", () => {
    const ok = loginResponse.safeParse({ token: "t", shell: "site", menu: [], user: { id: "1", name: "N", email: "e", role: "Supervisor", title: null, locale: "en", company: "C" } });
    expect(ok.success).toBe(true);
  });
  it("rejects a task with an unknown status", () => {
    expect(task.safeParse({ id: "1", title: "t", status: "DONE", progress: 1, dueDate: null, priority: "HIGH", project: { name: "p" } }).success).toBe(false);
  });
  it("refresh and module list shapes", () => {
    expect(refreshResponse.parse({ token: "t" })).toEqual({ token: "t" });
    expect(moduleList.safeParse({ title: "T", filters: [], empty: "none", canOpen: true, rows: [{ id: "1", title: "R", badge: { label: "ok", tone: "green" } }] }).success).toBe(true);
    expect(moduleList.safeParse({ title: "T", filters: [], empty: "none", canOpen: true, rows: [{ id: "1", title: "R", badge: { label: "ok", tone: "purple" } }] }).success).toBe(false);
  });
});

describe("enums stay in sync with the Prisma schema", () => {
  it("check:prisma passes", () => {
    expect(() => execFileSync("node", ["scripts/check-prisma-enums.mjs"], { cwd: __dirname + "/..", stdio: "pipe" })).not.toThrow();
  });
});
