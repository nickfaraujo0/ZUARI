import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** For load balancers and uptime monitors: 200 only if the database answers. Reveals nothing else. */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
