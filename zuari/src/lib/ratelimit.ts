import "server-only";
import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";

/**
 * Fixed-window counters kept in Postgres, so the limits hold across restarts and across server instances.
 * `hit` is one atomic upsert: concurrent requests cannot both slip under the limit.
 */
export type Limit = { allowed: boolean; count: number; retryAfterSec: number };

// All time comparisons use the database clock (UTC, matching Prisma's timestamp column), so clock drift between
// app servers, or between an app server and the database, cannot shorten or stretch a window.
const NOW = Prisma.sql`(now() AT TIME ZONE 'UTC')`;

export async function hit(key: string, max: number, windowMs: number): Promise<Limit> {
  const rows = await prisma.$queryRaw<{ count: number; retry: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${NOW} + (${windowMs}::int * interval '1 millisecond'))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${NOW} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${NOW} THEN ${NOW} + (${windowMs}::int * interval '1 millisecond') ELSE "RateLimit"."resetAt" END
    RETURNING "count", EXTRACT(EPOCH FROM ("resetAt" - ${NOW}))::float8 AS retry`;
  const { count, retry } = rows[0];
  if (Math.random() < 0.01) void prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "resetAt" < ${NOW}`.catch(() => {});
  return { allowed: count <= max, count, retryAfterSec: Math.max(1, Math.ceil(retry)) };
}

/** Read a counter without counting this request (used to refuse before doing expensive work). */
export async function peek(key: string, max: number): Promise<Limit> {
  const rows = await prisma.$queryRaw<{ count: number; retry: number }[]>`
    SELECT "count", EXTRACT(EPOCH FROM ("resetAt" - ${NOW}))::float8 AS retry FROM "RateLimit" WHERE "key" = ${key} AND "resetAt" > ${NOW}`;
  if (!rows[0]) return { allowed: true, count: 0, retryAfterSec: 0 };
  return { allowed: rows[0].count < max, count: rows[0].count, retryAfterSec: Math.max(1, Math.ceil(rows[0].retry)) };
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
