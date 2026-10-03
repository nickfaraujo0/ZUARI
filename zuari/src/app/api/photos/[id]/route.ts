import { getUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { photoScope } from "@/lib/access";
import { openPhoto } from "@/lib/storage";

// Photos are private project evidence: served only to signed-in users who can access the project.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await getUser();
  if (!u) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const photo = await prisma.progressPhoto.findFirst({ where: { id, ...photoScope(u) }, select: { storageKey: true, mime: true } });
  if (!photo) return new Response("Not found", { status: 404 });
  try {
    // ?size=thumb serves the 800px WebP made at upload (falls back to the original for older photos).
    const thumb = new URL(req.url).searchParams.get("size") === "thumb";
    const f = await openPhoto(photo.storageKey, thumb);
    return new Response(f.body, { headers: { "Content-Type": thumb ? "image/webp" : photo.mime, ...(f.size ? { "Content-Length": String(f.size) } : {}), "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
