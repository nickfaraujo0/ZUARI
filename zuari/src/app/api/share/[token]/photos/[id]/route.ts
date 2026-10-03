import { prisma } from "@/lib/db";
import { openPhoto } from "@/lib/storage";
import { shareHash } from "@/lib/share";

// Public, but only for photos a manager marked client-visible, through a valid (unrevoked, unexpired) link.
export async function GET(req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  const share = await prisma.clientShare.findUnique({ where: { tokenHash: shareHash(token) } });
  if (!share || share.revokedAt || (share.expiresAt && share.expiresAt < new Date())) return new Response("Not found", { status: 404 });
  const ph = await prisma.progressPhoto.findFirst({ where: { id, projectId: share.projectId, companyId: share.companyId, clientVisible: true }, select: { storageKey: true, mime: true } });
  if (!ph) return new Response("Not found", { status: 404 });
  const thumb = new URL(req.url).searchParams.get("size") === "thumb";
  try { return new Response((await openPhoto(ph.storageKey, thumb)).body, { headers: { "Content-Type": thumb ? "image/webp" : ph.mime, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } }); } catch { return new Response("Not found", { status: 404 }); }
}
