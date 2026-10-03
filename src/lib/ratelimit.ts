import "server-only";
import { headers } from "next/headers";
import { prisma } from "./db";

/**
 * Fixed-window counters kept in Postgres, so the limits hold across restarts and across server instances.
 * `hit` is one atomic upsert: concurrent requests cannot both slip under the limit.
 */
export type Limit = { allowed: boolean; count: number; retryAfterSec: number };

export async function hit(key: string, max: number, windowMs: number): Promise<Limit> {
  const resetAt = new Date(Date.now() + windowMs);
  const rows = await prisma.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= now() THEN ${resetAt} ELSE "RateLimit"."resetAt" END
    RETURNING "count", "resetAt"`;
  const { count, resetAt: until } = rows[0];
  if (Math.random() < 0.01) void prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } }).catch(() => {});
  return { allowed: count <= max, count, retryAfterSec: Math.max(1, Math.ceil((until.getTime() - Date.now()) / 1000)) };
}

/** Read a counter without counting this request (used to refuse before doing expensive work). */
export async function peek(key: string, max: number): Promise<Limit> {
  const r = await prisma.rateLimit.findUnique({ where: { key } });
  if (!r || r.resetAt <= new Date()) return { allowed: true, count: 0, retryAfterSec: 0 };
  return { allowed: r.count < max, count: r.count, retryAfterSec: Math.max(1, Math.ceil((r.resetAt.getTime() - Date.now()) / 1000)) };
}

export const clear = (prefix: string) => prisma.rateLimit.deleteMany({ where: { key: { startsWith: prefix } } });

/**
 * The caller's address. Behind a load balancer or platform proxy the real address is the first entry of
 * X-Forwarded-For, so deploy only behind a proxy that overwrites that header (Fly, Railway, Vercel and most
 * load balancers do). Direct connections with no header share one "unknown" bucket.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}
