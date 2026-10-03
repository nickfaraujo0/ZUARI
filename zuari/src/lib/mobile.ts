import "server-only";
import { getUser } from "./auth";
import { capsOf, UserError } from "./access";
import { isSiteRole } from "./roles";
import { NAV_GROUPS } from "./nav-data";

/** Wraps a mobile API handler: 401 without a valid token, JSON errors instead of redirects. */
export function api(handler: (u: NonNullable<Awaited<ReturnType<typeof getUser>>>, req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    const u = await getUser();
    if (!u) return Response.json({ error: "Please sign in again." }, { status: 401 });
    try {
      return Response.json(await handler(u, req, ctx), { headers: { "Cache-Control": "private, no-store" } });
    } catch (e) {
      if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
      console.error("[mobile api]", e);
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}
export const userJson = (u: NonNullable<Awaited<ReturnType<typeof getUser>>>) => ({ id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, locale: u.locale, company: u.company.name });

type U = NonNullable<Awaited<ReturnType<typeof getUser>>>;
export type MenuGroup = { label: string; items: { label: string; path: string }[] };

// Site roles keep their native tabs; everything else in ZUARI Site (and the whole office app for office roles) opens in the app's web view.
function menuFor(u: U): MenuGroup[] {
  if (isSiteRole(u.role)) {
    const contractor = u.role === "CONTRACTOR";
    const items = [["Materials", "/site/materials", true], ["Inspections", "/site/inspections", true], ["Safety", "/site/safety", false], ["Log a delay", "/site/delay", false], ["Tools & equipment", "/site/inventory", true], ["Drawings & documents", "/site/drawings", false], ["Notifications", "/site/notifications", false], ["Profile & password", "/site/profile", false]] as const;
    return [{ label: "ZUARI Site", items: items.filter(([, , hide]) => !(hide && contractor)).map(([label, path]) => ({ label, path })) }];
  }
  const caps = capsOf(u);
  const ok = (cap?: string | string[]) => !cap || (Array.isArray(cap) ? cap.some((c) => caps.has(c as never)) : caps.has(cap as never));
  return NAV_GROUPS.map((g) => ({ label: g.label || "Overview", items: g.items.filter((i) => ok(i.cap)).map((i) => ({ label: i.label, path: i.href })) })).filter((g) => g.items.length);
}
export const profileJson = (u: U) => ({ user: userJson(u), shell: isSiteRole(u.role) ? "site" : "office", menu: menuFor(u) });
