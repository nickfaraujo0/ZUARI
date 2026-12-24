import { getUser } from "@/lib/auth";
import { stampOf } from "@/lib/live";

export const dynamic = "force-dynamic";

/** Current change counter for the signed-in user's company. Polled by <LiveRefresh />. */
export async function GET() {
  const u = await getUser();
  if (!u) return Response.json({ error: "Please sign in again." }, { status: 401 });
  return Response.json({ v: await stampOf(u.companyId) }, { headers: { "Cache-Control": "no-store" } });
}
