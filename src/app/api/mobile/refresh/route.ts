import { MOBILE_MAX_AGE, getUser, signToken } from "@/lib/auth";

/** Trades a still-valid token for a fresh 7-day one. A revoked or expired token gets 401, as everywhere else. */
export async function POST() {
  const u = await getUser();
  if (!u) return Response.json({ error: "Please sign in again." }, { status: 401 });
  return Response.json({ token: await signToken(u.id, u.tokenVersion, MOBILE_MAX_AGE) }, { headers: { "Cache-Control": "no-store" } });
}
