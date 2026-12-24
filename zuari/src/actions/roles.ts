"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { action, cuid, obj } from "@/lib/action";
import { assertCap, UserError } from "@/lib/access";
import { CAP_IDS, type Capability } from "@/lib/permissions";
import { logActivity } from "@/lib/services";
import { CUSTOM_ROLES_ENABLED } from "@/lib/roles";

const assertEnabled = () => { if (!CUSTOM_ROLES_ENABLED) throw new UserError("Custom roles are switched off. Use Director, Site Engineer or Accountant."); };

const ROLES = ["DIRECTOR", "PROJECT_MANAGER", "ACCOUNTANT", "SITE_ENGINEER", "SITE_SUPERVISOR", "CONTRACTOR"] as const;
const capsField = z.array(z.enum(CAP_IDS as [Capability, ...Capability[]])).default([]);

/** Every "perm_<capId>" checkbox that came back checked. */
function permsFrom(fd: FormData): Capability[] {
  return CAP_IDS.filter((c) => fd.get(`perm_${c}`) === "on");
}

export const createRole = action(async (u, fd) => {
  assertEnabled();
  assertCap(u, "manage_company_settings", "Only people with Company settings can do that.");
  const d = z.object({ name: z.string().min(2, "Name is required").max(60), description: z.string().max(200).optional(), baseRole: z.enum(ROLES) }).parse(obj(fd));
  const permissions = capsField.parse(permsFrom(fd));
  if (await prisma.customRole.findFirst({ where: { companyId: u.companyId, name: d.name } })) throw new UserError("A role with this name already exists.");
  const role = await prisma.customRole.create({ data: { companyId: u.companyId, name: d.name, description: d.description, baseRole: d.baseRole, permissions } });
  await logActivity({ companyId: u.companyId, actorId: u.id, type: "ROLE", message: `${u.name} created the role "${role.name}"` });
  revalidatePath("/", "layout"); redirect("/settings/roles");
});

export const updateRole = action(async (u, fd) => {
  assertEnabled();
  assertCap(u, "manage_company_settings", "Only people with Company settings can do that.");
  const d = z.object({ id: cuid("Role"), name: z.string().min(2, "Name is required").max(60), description: z.string().max(200).optional() }).parse(obj(fd));
  const permissions = capsField.parse(permsFrom(fd));
  const existing = await prisma.customRole.findFirst({ where: { id: d.id, companyId: u.companyId } });
  if (!existing) throw new UserError("Role not found.");
  if (await prisma.customRole.findFirst({ where: { companyId: u.companyId, name: d.name, id: { not: d.id } } })) throw new UserError("A role with this name already exists.");
  await prisma.customRole.update({ where: { id: d.id }, data: { name: d.name, description: d.description, permissions } });
  await logActivity({ companyId: u.companyId, actorId: u.id, type: "ROLE", message: `${u.name} updated the role "${d.name}"` });
  revalidatePath("/", "layout"); return { message: "Role saved" };
});

export const deleteRole = action(async (u, fd) => {
  assertEnabled();
  assertCap(u, "manage_company_settings", "Only people with Company settings can do that.");
  const { id } = z.object({ id: cuid("Role") }).parse(obj(fd));
  const role = await prisma.customRole.findFirst({ where: { id, companyId: u.companyId }, include: { _count: { select: { users: true } } } });
  if (!role) throw new UserError("Role not found.");
  if (role._count.users > 0) throw new UserError(`${role.name} is assigned to ${role._count.users} ${role._count.users === 1 ? "person" : "people"}. Move them to another role first.`);
  await prisma.customRole.delete({ where: { id } });
  revalidatePath("/", "layout"); redirect("/settings/roles");
});

/** Gives someone a custom role's permissions in place of their base role's defaults, or clears it back to those defaults. */
export const assignRole = action(async (u, fd) => {
  assertEnabled();
  assertCap(u, "manage_company_settings", "Only people with Company settings can do that.");
  const d = z.object({ userId: cuid("Person"), customRoleId: z.string().optional() }).parse(obj(fd));
  const target = await prisma.user.findFirst({ where: { id: d.userId, companyId: u.companyId } });
  if (!target) throw new UserError("Person not found.");
  let role = null;
  if (d.customRoleId) {
    role = await prisma.customRole.findFirst({ where: { id: d.customRoleId, companyId: u.companyId } });
    if (!role) throw new UserError("Role not found.");
    if (role.baseRole !== target.role) throw new UserError(`${role.name} is built for ${role.baseRole.replace("_", " ").toLowerCase()}s, not ${target.name}'s role.`);
  }
  await prisma.user.update({ where: { id: target.id }, data: { customRoleId: role?.id ?? null } });
  revalidatePath("/", "layout");
  return { message: role ? `${target.name} now has the "${role.name}" role.` : `${target.name} is back to standard permissions for their role.` };
});
