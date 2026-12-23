import { getUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap, projectScope } from "@/lib/access";
import { openPhoto } from "@/lib/storage";

// Check-in photos show people's faces: only staff who run operations or record site activity on that
// project may see them, and contractors only the ones they took themselves.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response("Unauthorized", { status: 401 });
  if (!hasCap(u, "manage_operations") && !hasCap(u, "record_site_activity")) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  const a = await prisma.attendance.findFirst({
    where: { id, companyId: u.companyId, photoKey: { not: null }, project: projectScope(u), ...(u.role === "CONTRACTOR" ? { markedById: u.id } : {}) },
    select: { photoKey: true, photoMime: true },
  });
  if (!a?.photoKey) return new Response("Not found", { status: 404 });
  try {
    const thumb = new URL(req.url).searchParams.get("size") === "thumb";
    const f = await openPhoto(a.photoKey, thumb);
    return new Response(f.body, { headers: { "Content-Type": thumb ? "image/webp" : (a.photoMime ?? "image/jpeg"), ...(f.size ? { "Content-Length": String(f.size) } : {}), "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
