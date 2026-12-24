import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import type { Role } from "@prisma/client";
import { isSiteRole } from "./roles";
import { prefersPhone, VIEW_COOKIE } from "./device";

const COOKIE = "zuari_session";
const MAX_AGE = 60 * 60 * 24 * 30;
/** The mobile app's token is shorter-lived; the app swaps it for a fresh one on launch and when it returns to the foreground. */
export const MOBILE_MAX_AGE = 60 * 60 * 24 * 7;
const key = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
};

export const hashPassword = (p: string) => bcrypt.hash(p, 11);
export const verifyPassword = (p: string, h: string) => bcrypt.compare(p, h);

/** Signed session token. The web app keeps it in a cookie; the mobile app sends it as `Authorization: Bearer`. */
export const signToken = (userId: string, version = 0, ttlSec = MAX_AGE) => new SignJWT({ v: version }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime(`${ttlSec}s`).sign(key());

/** Short-lived, single-purpose token the mobile app hands to its embedded web view so the web app can set its own session cookie. */
export const signHandoff = (userId: string, version = 0) => new SignJWT({ v: version, purpose: "handoff" }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("60s").sign(key());
export async function verifyHandoff(code: string) {
  try {
    const { payload } = await jwtVerify(code, key(), { algorithms: ["HS256"] });
    if (payload.purpose !== "handoff" || !payload.sub) return null;
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, active: true, tokenVersion: true } });
    return user && user.active && (payload.v ?? -1) === user.tokenVersion ? user : null;
  } catch { return null; }
}

export async function createSession(userId: string, version = 0) {
  const token = await signToken(userId, version);
  const jar = await cookies();
  jar.delete(ROLE_COOKIE); jar.delete(AS_COOKIE);
  jar.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.AUTH_INSECURE_COOKIES !== "1", path: "/", maxAge: MAX_AGE });
}
export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE); jar.delete(ROLE_COOKIE); jar.delete(AS_COOKIE);
}

/** Cookies for working in another role and for a Director viewing the app as someone else. Both are re-checked on every request. */
export const ROLE_COOKIE = "zuari-role";
export const AS_COOKIE = "zuari-as";
const USER_INCLUDE = { company: true, customRole: true } as const;

/** Every role a person holds: their main role first, then extra roles. */
export const rolesOf = (u: { role: Role; extraRoles: Role[] }) => [u.role, ...u.extraRoles.filter((r) => r !== u.role)];

/** The signed-in person, before any role switch or "view as". */
const getRealUser = cache(async () => {
  // A bearer token (mobile app) wins over the cookie. Bearer tokens are never sent automatically by a browser, so they carry no CSRF risk.
  const bearer = (await headers()).get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const token = bearer ?? (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: USER_INCLUDE });
    if (!user || !user.active || (payload.v ?? -1) !== user.tokenVersion) return null;
    return { user, bearer: !!bearer };
  } catch {
    return null;
  }
});

/**
 * The person the app acts as for this request. Normally the signed-in person. Two switches change that:
 * - "Work as" another of their own roles (ROLE_COOKIE): same person, different role and capabilities.
 * - "View as" (AS_COOKIE, Directors only): the whole app runs as the chosen person; `viewer` is the real Director,
 *   and anything they do is logged as done by the Director while viewing as that person.
 * The user is always re-read from the database, so role changes and deactivation apply immediately.
 */
export const getUser = cache(async () => {
  const r = await getRealUser();
  if (!r) return null;
  const real = r.user;
  const roles = rolesOf(real);
  const me = { ...real, roles, viewer: null as { id: string; name: string } | null };
  if (r.bearer) return me; // the native app has no switcher
  const jar = await cookies();
  const asId = jar.get(AS_COOKIE)?.value;
  if (asId && asId !== real.id && roles.includes("DIRECTOR")) {
    const t = await prisma.user.findFirst({ where: { id: asId, companyId: real.companyId, active: true }, include: USER_INCLUDE });
    if (t) return { ...t, roles: [t.role], viewer: { id: real.id, name: real.name } };
  }
  const want = jar.get(ROLE_COOKIE)?.value as Role | undefined;
  if (want && want !== real.role && roles.includes(want)) return { ...me, role: want, customRole: null };
  return me;
});
export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;
/** The signed-in person themselves, ignoring any role switch or "view as". */
export const getSignedInUser = async () => (await getRealUser())?.user ?? null;

export async function requireUser() {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}
/** Where someone lands after sign-in: site roles always get the phone layout; office roles get it on a phone. */
export async function homeFor(u: { role: string }) {
  if (isSiteRole(u.role)) return "/site";
  const ua = (await headers()).get("user-agent") ?? "";
  return prefersPhone(ua, (await cookies()).get(VIEW_COOKIE)?.value, u.role) ? "/site" : "/dashboard";
}
