import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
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
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.AUTH_INSECURE_COOKIES !== "1", path: "/", maxAge: MAX_AGE });
}
export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

// The user is always re-read from the database, so role changes and deactivation apply immediately.
export const getUser = cache(async () => {
  // A bearer token (mobile app) wins over the cookie. Bearer tokens are never sent automatically by a browser, so they carry no CSRF risk.
  const bearer = (await headers()).get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const token = bearer ?? (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: { company: true, customRole: true } });
    return user && user.active && (payload.v ?? -1) === user.tokenVersion ? user : null;
  } catch {
    return null;
  }
});
export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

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
