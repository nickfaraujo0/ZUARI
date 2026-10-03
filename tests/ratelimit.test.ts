import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { clear, hit, peek } from "@/lib/ratelimit";

// Needs the Postgres from `npm run db:up` (CI provides one).
const P = `test:${Date.now()}:`;
afterAll(async () => { await clear(P); await prisma.$disconnect(); });

describe("rate limiter (Postgres-backed)", () => {
  it("allows up to the limit, then refuses with a retry time", async () => {
    const k = `${P}basic`;
    for (let i = 1; i <= 3; i++) expect((await hit(k, 3, 60_000)).allowed).toBe(true);
    const over = await hit(k, 3, 60_000);
    expect(over.allowed).toBe(false);
    expect(over.retryAfterSec).toBeGreaterThan(0);
  });
  it("peek reads without counting", async () => {
    const k = `${P}peek`;
    await hit(k, 2, 60_000);
    expect((await peek(k, 2)).count).toBe(1);
    expect((await peek(k, 2)).count).toBe(1);
  });
  it("starts a new window once the old one has expired", async () => {
    const k = `${P}window`;
    await hit(k, 1, 50);
    expect((await hit(k, 1, 50)).allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 80));
    expect((await hit(k, 1, 50)).allowed).toBe(true);
  });
  it("is atomic: concurrent requests cannot both slip under the limit", async () => {
    const k = `${P}race`;
    const results = await Promise.all(Array.from({ length: 25 }, () => hit(k, 10, 60_000)));
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
  });
  it("clear removes counters by prefix", async () => {
    await hit(`${P}x:1`, 1, 60_000);
    await hit(`${P}x:2`, 1, 60_000);
    await clear(`${P}x:`);
    expect((await peek(`${P}x:1`, 1)).count).toBe(0);
  });
});
