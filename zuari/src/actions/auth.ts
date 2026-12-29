"use server";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { action, obj } from "@/lib/action";
import { UserError } from "@/lib/access";
import { createSession, destroySession, hashPassword, homeFor } from "@/lib/auth";
import { clearLoginLimits, verifyLogin } from "@/lib/login";
import { logActivity } from "@/lib/services";
import { appUrl, sendMail } from "@/lib/mail";

// Accepts short company addresses such as name@coastalindia (no ".com"), as well as ordinary emails.
const email = z.string().trim().regex(/^[^\s@]+@[^\s@]+$/, "Enter a valid email address").transform((s) => s.toLowerCase());

export const signup = action(async (_u, fd) => {
  const d = z.object({
    companyName: z.string().min(2, "Company name is required").max(80),
    name: z.string().min(2, "Your name is required").max(80),
    email,
    password: z.string().min(8, "Password must be at least 8 characters").max(100),
    title: z.string().max(60).optional(),
  }).parse(obj(fd));
  if (await prisma.user.findUnique({ where: { email: d.email } })) throw new UserError("An account with this email already exists.");
  const user = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({ data: { name: d.companyName } });
    const u = await tx.user.create({ data: { companyId: company.id, email: d.email, name: d.name, title: d.title ?? "Director", role: "DIRECTOR", passwordHash: await hashPassword(d.password) } });
    await logActivity({ companyId: company.id, actorId: u.id, type: "COMPANY_CREATED", message: `${company.name} workspace created` }, tx);
    return u;
  });
  await createSession(user.id, user.tokenVersion);
  redirect("/dashboard");
}, { auth: false });

/** Failed-login limits per account+address, per account and per address (see lib/login.ts). */
export const login = action(async (_u, fd) => {
  const d = z.object({ email, password: z.string().min(1, "Enter your password") }).parse(obj(fd));
  const user = await verifyLogin(d.email, d.password);
  await createSession(user.id, user.tokenVersion);
  redirect(await homeFor(user));
}, { auth: false });

export async function logout() {
  await destroySession();
  redirect("/login");
}

// ── Self-service password reset ────────────────────────────────
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const GENERIC = "If that email has an account, a reset link is on its way. It expires in 1 hour.";

/** Always answers the same way, so it can't be used to discover which emails have accounts. */
export const requestPasswordReset = action(async (_u, fd) => {
  const { email: to } = z.object({ email }).parse(obj(fd));
  const user = await prisma.user.findUnique({ where: { email: to } });
  if (user && user.active && (await prisma.passwordReset.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 3600e3) } } })) < 3) {
    const token = randomBytes(32).toString("base64url");
    await prisma.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600e3) } });
    try { await sendMail({ to: user.email, subject: "Reset your ZUARI password", text: `Hi ${user.name},\n\nUse this link to choose a new password (valid for 1 hour):\n${appUrl()}/reset-password?token=${token}\n\nIf you didn't ask for this, you can ignore this email.` }); }
    catch (e) { console.error("[mail]", e); }
  }
  return { message: GENERIC };
}, { auth: false });

export const completePasswordReset = action(async (_u, fd) => {
  const d = z.object({ token: z.string().min(20, "This reset link is invalid or has expired."), next: z.string().min(8, "Password must be at least 8 characters").max(100), confirm: z.string() }).parse(obj(fd));
  if (d.next !== d.confirm) throw new UserError("The passwords don't match.");
  const rec = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(d.token) }, include: { user: true } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date() || !rec.user.active) throw new UserError("This reset link is invalid or has expired. Request a new one.");
  await prisma.$transaction([
    prisma.user.update({ where: { id: rec.userId }, data: { passwordHash: await hashPassword(d.next), tokenVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null } }),
    prisma.passwordReset.updateMany({ where: { userId: rec.userId, usedAt: null }, data: { usedAt: new Date() } }),
  ]);
  await clearLoginLimits(rec.userId);
  redirect("/login?reset=1");
}, { auth: false });
