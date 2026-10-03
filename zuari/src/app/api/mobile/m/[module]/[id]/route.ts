import { api } from "@/lib/mobile";
import { MODULES } from "@/lib/mobile-modules";
import { UserError } from "@/lib/access";

export const GET = api(async (u, _req, ctx) => {
  const { module, id } = await ctx.params;
  const m = MODULES[module];
  if (!m || !m.allow(u) || !m.detail) throw new UserError("You don't have access to that.");
  const d = await m.detail(u, id);
  if (!d) throw new UserError("Not found.");
  return d;
});
