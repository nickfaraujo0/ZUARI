import { api } from "@/lib/mobile";
import { MODULES } from "@/lib/mobile-modules";
import { UserError } from "@/lib/access";

export const GET = api(async (u, req, ctx) => {
  const m = MODULES[(await ctx.params).module];
  if (!m || !m.allow(u)) throw new UserError("You don't have access to that.");
  const filter = new URL(req.url).searchParams.get("filter") ?? "";
  return { title: m.title, filters: m.filters ?? [], empty: m.empty, canOpen: !!m.detail, rows: await m.list(u, filter) };
});
