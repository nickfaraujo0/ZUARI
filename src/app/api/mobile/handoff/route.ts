import { redirect } from "next/navigation";
import { createSession, getUser, signHandoff, verifyHandoff } from "@/lib/auth";

/** POST (bearer): mint a 60-second handoff code. */
export async function POST() {
  const u = await getUser();
  if (!u) return Response.json({ error: "Please sign in again." }, { status: 401 });
  return Response.json({ code: await signHandoff(u.id, u.tokenVersion) }, { headers: { "Cache-Control": "no-store" } });
}

/** GET ?code=&next=: the web view opens this; it sets the web session cookie and lands on `next`. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const user = await verifyHandoff(sp.get("code") ?? "");
  if (!user) redirect("/login");
  const next = sp.get("next") ?? "/dashboard";
  await createSession(user.id, user.tokenVersion);
  redirect(/^\/(?!\/)[\w\-/.?=&%]*$/.test(next) ? next : "/dashboard"); // same-site paths only
}
