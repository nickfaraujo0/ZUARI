// The server's clock, so phones can correct their own when stamping attendance photos.
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
