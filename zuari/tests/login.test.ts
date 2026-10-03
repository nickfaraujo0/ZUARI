import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let ip = "10.0.0.1";
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": ip }) }));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));

import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { clearLoginLimits, verifyLogin } from "@/lib/login";
import { clear } from "@/lib/ratelimit";

const stamp = Date.now();
const email = `login-test-${stamp}@example.test`;
const other = `login-test-b-${stamp}@example.test`;
let userId = "", otherId = "", companyId = "";

beforeAll(async () => {
  const c = await prisma.company.create({ data: { name: `login-test-${stamp}` } });
  companyId = c.id;
  const mk = (e: string) => prisma.user.create({ data: { companyId, email: e, name: "T", role: "DIRECTOR", passwordHash: "" } });
  const [a, b] = await Promise.all([mk(email), mk(other)]);
  userId = a.id; otherId = b.id;
  const passwordHash = await bcrypt.hash("correct-horse-battery", 4); // low cost: the cost is stored in the hash, and these tests are about throttling, not hashing
  await prisma.user.updateMany({ where: { companyId }, data: { passwordHash } });
});
afterAll(async () => {
  await clear(`login:${userId}:`); await clear(`login:${otherId}:`); await clear("login:ip:10.9.");
  await prisma.company.delete({ where: { id: companyId } }); // cascades to users
  await prisma.$disconnect();
});

const bad = (e = email) => verifyLogin(e, "wrong").catch((x: Error) => x.message);

// Unknown emails still pay for a full-cost bcrypt comparison (to hide whether the account exists), and the spray test makes 20+.
describe("login throttling", { timeout: 90_000 }, () => {
  it("accepts the right password", async () => {
    ip = "10.9.0.1";
    expect((await verifyLogin(email, "correct-horse-battery")).id).toBe(userId);
  });

  it("locks one account+address after 5 failures", async () => {
    ip = "10.9.0.2";
    for (let i = 0; i < 5; i++) expect(await bad()).toBe("Invalid email or password.");
    expect(await bad()).toMatch(/Too many failed attempts/);
    // even the right password is refused while locked
    await expect(verifyLogin(email, "correct-horse-battery")).rejects.toThrow(/Too many failed attempts/);
  });

  it("does NOT lock the real user out when the attacker is on a different address", async () => {
    ip = "10.9.0.2"; // the attacker's address is still locked from the previous test
    await expect(verifyLogin(email, "correct-horse-battery")).rejects.toThrow(/Too many/);
    ip = "10.9.0.3"; // the real user, elsewhere
    expect((await verifyLogin(email, "correct-horse-battery")).id).toBe(userId);
  });

  it("a successful sign-in resets the counters for that account", async () => {
    ip = "10.9.0.4";
    for (let i = 0; i < 4; i++) await bad();
    await verifyLogin(email, "correct-horse-battery");
    for (let i = 0; i < 4; i++) expect(await bad()).toBe("Invalid email or password.");
  });

  it("clearLoginLimits unlocks (used by password reset and admin reset)", async () => {
    ip = "10.9.0.2";
    await clearLoginLimits(userId);
    expect((await verifyLogin(email, "correct-horse-battery")).id).toBe(userId);
  });

  it("one address spraying many accounts is cut off at 20 failures", async () => {
    ip = "10.9.0.5";
    for (let i = 0; i < 20; i++) expect(await bad(`spray-${i}-${stamp}@example.test`)).toBe("Invalid email or password.");
    expect(await bad(`spray-x-${stamp}@example.test`)).toMatch(/Too many failed attempts/);
    // the same address is refused for real accounts too
    await expect(verifyLogin(other, "correct-horse-battery")).rejects.toThrow(/Too many failed attempts/);
  });

  it("unknown emails look the same as wrong passwords", async () => {
    ip = "10.9.0.6";
    expect(await bad(`ghost-${stamp}@example.test`)).toBe("Invalid email or password.");
  });
});
