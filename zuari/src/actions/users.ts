"use server";
import { randomBytes } from "node:crypto";
import { clearLoginLimits } from "@/lib/login";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { action, cuid, obj } from "@/lib/action";
import { assertCap, assertProject, isDirector, projectScope, UserError } from "@/lib/access";
import { hashPassword } from "@/lib/auth";
import { phoneKey } from "@/lib/phone";
import { logActivity, notify } from "@/lib/services";
import { ROLE_LABEL } from "@/lib/utils";
import { ACTIVE_ROLES } from "@zuari/shared";
import { isSiteRole } from "@/lib/roles";

export const createUser = action(async (u, fd) => {
  assertCap(u, "add_team_members", "Only people with Add people & reset passwords can do that.");
  const d = z.object({
    name: z.string().min(2, "Name is required").max(80),
    email: z.string().trim().regex(/^[^\s@]+@[^\s@]+$/, "Enter a valid email address").transform((s) => s.toLowerCase()), // name@company is allowed (no ".com" needed)
    role: z.enum(ACTIVE_ROLES, { error: "Choose Director, Site Engineer or Accountant." }),
    title: z.string().max(60).optional(),
    phone: z.string().max(30).optional(),
    password: z.string().min(8, "Password must be at least 8 characters").max(100).optional(),
    projectId: z.string().optional(),
  }).parse(obj(fd));
  if (!isDirector(u) && !isSiteRole(d.role)) throw new UserError("Project managers can only add site staff and contractors.");
  const project = d.projectId ? await assertProject(u, d.projectId) : null;
  if (await prisma.user.findUnique({ where: { email: d.email } })) throw new UserError("An account with this email already exists.");
  const password = d.password ?? `Zu-${randomBytes(4).toString("hex")}`;
  const person = await prisma.user.create({
    data: {
      companyId: u.companyId, phoneKey: phoneKey(d.phone), email: d.email, name: d.name, role: d.role, title: d.title, phone: d.phone, passwordHash: await hashPassword(password),
      ...(project ? { memberships: { create: { companyId: u.companyId, projectId: project.id } } } : {}),
    },
  });
  await logActivity({ companyId: u.companyId, projectId: project?.id, actorId: u.id, type: "USER_ADDED", message: `${person.name} joined as ${ROLE_LABEL[person.role]}`, detail: project?.name });
  if (project) await notify(u.companyId, [person.id], { type: "PROJECT_ASSIGNED", title: "You were added to a project", body: project.name, href: "/site" });
  revalidatePath("/", "layout");
  return { message: `${person.name} can now sign in with ${person.email} and password ${password} — share it securely.` };
});

/** Managers issue a fresh temporary password (there is no email delivery in the MVP). Directors: anyone; PMs: supervisors on their projects. */
export const resetPassword = action(async (u, fd) => {
  assertCap(u, "add_team_members", "Only people with Add people & reset passwords can do that.");
  const { userId } = z.object({ userId: cuid("Person") }).parse(obj(fd));
  const target = await prisma.user.findFirst({ where: { id: userId, companyId: u.companyId } });
  if (!target || target.id === u.id) throw new UserError("Person not found.");
  if (!isDirector(u) && (!isSiteRole(target.role) || !(await prisma.projectMember.findFirst({ where: { userId: target.id, project: projectScope(u) } }))))
    throw new UserError("You can only reset passwords for site staff on your projects.");
  const password = `Zu-${randomBytes(4).toString("hex")}`;
  await prisma.user.update({ where: { id: target.id }, data: { passwordHash: await hashPassword(password), tokenVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null } });
  await clearLoginLimits(target.id);
  return { message: `Temporary password for ${target.name}: ${password} — share it securely and ask them to change it under Profile.` };
});

export const setUserActive = action(async (u, fd) => {
  assertCap(u, "deactivate_accounts", "Only people with Deactivate / reactivate accounts can do that.");
  const d = z.object({ userId: cuid("Person"), active: z.enum(["true", "false"]) }).parse(obj(fd));
  const target = await prisma.user.findFirst({ where: { id: d.userId, companyId: u.companyId } });
  if (!target || target.id === u.id) throw new UserError("You can't change your own access.");
  const active = d.active === "true";
  if (active && !(ACTIVE_ROLES as readonly string[]).includes(target.role)) throw new UserError(`The ${ROLE_LABEL[target.role]} role has been retired. Add ${target.name} again as a Director, Site Engineer or Accountant.`);
  await prisma.user.update({ where: { id: target.id }, data: { active, ...(active ? {} : { tokenVersion: { increment: 1 } }) } });
  revalidatePath("/", "layout");
  return { message: active ? `${target.name} can sign in again.` : `${target.name} was deactivated and signed out.` };
});

/** Directors give someone extra roles they can switch to (on top of their main role). */
export const setExtraRoles = action(async (u, fd) => {
  assertCap(u, "manage_company_settings", "Only Directors can change someone's roles.");
  const id = z.string().min(1).parse(fd.get("userId"));
  const target = await prisma.user.findFirst({ where: { id, companyId: u.companyId } });
  if (!target) throw new UserError("Person not found.");
  const picked = fd.getAll("extraRoles").map(String);
  const extraRoles = ACTIVE_ROLES.filter((r) => r !== target.role && picked.includes(r));
  await prisma.user.update({ where: { id: target.id }, data: { extraRoles } });
  await logActivity({ companyId: u.companyId, actorId: u.id, type: "TEAM", message: `${target.name}'s roles updated`, detail: [ROLE_LABEL[target.role], ...extraRoles.map((r) => ROLE_LABEL[r])].join(", ") });
  revalidatePath("/", "layout");
  return { message: extraRoles.length ? `${target.name} can now also work as ${extraRoles.map((r) => ROLE_LABEL[r]).join(" and ")}.` : `${target.name} now has only the ${ROLE_LABEL[target.role]} role.` };
});
