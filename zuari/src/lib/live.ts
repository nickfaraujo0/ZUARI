import "server-only";
import { prisma } from "./db";

/**
 * Live updates. Every successful change bumps a per-company counter; open screens poll /api/live and
 * refresh when it moves. A failure here must never fail the change itself, so errors are only logged.
 */
export async function touch(companyId: string | null | undefined) {
  if (!companyId) return;
  try {
    await prisma.liveStamp.upsert({ where: { companyId }, create: { companyId, seq: 1 }, update: { seq: { increment: 1 } } });
  } catch (e) {
    console.error("[live]", e);
  }
}

export async function stampOf(companyId: string) {
  const r = await prisma.liveStamp.findUnique({ where: { companyId }, select: { seq: true } });
  return r?.seq ?? 0;
}
