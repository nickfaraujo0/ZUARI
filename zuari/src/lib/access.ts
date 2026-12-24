import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { getUser, type SessionUser } from "./auth";
import { UserError } from "./errors";
import { isSiteRole } from "./roles";
import { CAP_LABEL, DEFAULT_CAPS, type Capability, isCapability } from "./permissions";
export { UserError };

/*
 * Roles. Only DIRECTOR, SITE_ENGINEER and ACCOUNTANT can be assigned (ACTIVE_ROLES in @zuari/shared); the other
 * three are retired but keep their rules here in case they return.
 *  DIRECTOR         everything, whole company
 *  PROJECT_MANAGER  manages assigned projects (tasks, people, procurement, workforce, documents)
 *  ACCOUNTANT       whole company, read-only on operations; owns budgets, expenses, payments
 *  SITE_ENGINEER    mobile; sees all work in member projects; can verify tasks and upload drawings
 *  SITE_SUPERVISOR  mobile; sees only tasks assigned to them
 *  CONTRACTOR       mobile; external: assigned tasks and own photos only, no internal documents
 */
type U = Pick<SessionUser, "role">;
// Structural: who a person IS, used for data scoping and the site/office app shell. Not affected by custom roles.
export const isDirector = (u: U) => u.role === "DIRECTOR";
/** Personal settings (profile, password, this device's notifications) belong to the signed-in person, never to someone a Director is viewing as. */
export function assertNotViewing(u: { name: string; viewer?: { name: string } | null }) {
  if (u.viewer) throw new UserError(`You're viewing the app as ${u.name}. Stop viewing to change personal settings.`);
}
export const isManager = (u: U) => u.role === "DIRECTOR" || u.role === "PROJECT_MANAGER";
export const isFinance = (u: U) => u.role === "DIRECTOR" || u.role === "ACCOUNTANT";
export const isSite = (u: U) => isSiteRole(u.role);
// Capability-driven: what a person may DO. A custom role can grant or withhold these independent of the above.
export const canUploadDocs = (u: CapU) => hasCap(u, "upload_documents");
const seesWholeCompany = (u: U) => u.role === "DIRECTOR" || u.role === "ACCOUNTANT";
const seesAllTasks = (u: U) => isManager(u) || u.role === "ACCOUNTANT" || u.role === "SITE_ENGINEER";

/*
 * Capabilities (see lib/permissions.ts for the catalogue).
 * A custom role, when assigned, REPLACES its holder's default capability set — it doesn't add to it.
 * Its base role still decides the app shell (site vs office) and data scoping above: that's structural,
 * not something a custom role can grant. Capabilities only decide which actions and pages they can reach.
 */
type CapU = Pick<SessionUser, "role"> & { customRole?: { permissions: string[] } | null };
export function capsOf(u: CapU): Set<Capability> {
  const list = u.customRole ? u.customRole.permissions.filter(isCapability) : DEFAULT_CAPS[u.role as keyof typeof DEFAULT_CAPS];
  return new Set(list);
}
export const hasCap = (u: CapU, cap: Capability) => capsOf(u).has(cap);
export function assertCap(u: CapU, cap: Capability, message?: string) {
  if (!hasCap(u, cap)) throw new UserError(message ?? `You don't have permission to do that (needs "${CAP_LABEL[cap]}").`);
}
/** True for anyone who can see or touch project finances at all (budget, expenses, or payments). */
export const hasFinanceAccess = (u: CapU) => hasCap(u, "manage_budget") || hasCap(u, "record_expenses") || hasCap(u, "record_payments");

/** Every project query must go through this: tenant + membership. */
export const projectScope = (u: SessionUser): Prisma.ProjectWhereInput => ({
  companyId: u.companyId,
  ...(seesWholeCompany(u) ? {} : { members: { some: { userId: u.id } } }),
});
export const taskScope = (u: SessionUser): Prisma.TaskWhereInput => ({
  companyId: u.companyId, project: projectScope(u), ...(seesAllTasks(u) ? {} : { assigneeId: u.id }),
});
export const issueScope = (u: SessionUser): Prisma.IssueWhereInput => ({
  companyId: u.companyId, project: projectScope(u), ...(seesAllTasks(u) ? {} : { OR: [{ reporterId: u.id }, { assigneeId: u.id }] }),
});
/** Contractors only ever see their own photos. */
export const photoScope = (u: SessionUser): Prisma.ProgressPhotoWhereInput => ({
  companyId: u.companyId, project: projectScope(u), ...(u.role === "CONTRACTOR" ? { userId: u.id } : {}),
});
/** Documents are filtered by audience: managers/accountant see all; site staff see PROJECT+EXTERNAL; contractors only EXTERNAL. */
export const docScope = (u: SessionUser): Prisma.DocumentWhereInput => ({
  companyId: u.companyId, project: projectScope(u),
  ...(isManager(u) || u.role === "ACCOUNTANT" ? {} : { audience: { in: u.role === "CONTRACTOR" ? ["EXTERNAL"] : ["PROJECT", "EXTERNAL"] } }),
});

export const getProject = (u: SessionUser, id: string) => prisma.project.findFirst({ where: { id, ...projectScope(u) } });

/** For pages: 404 instead of leaking that a project exists. Cached per request (layout + page share it). */
const loadProject = cache(async (id: string) => {
  const u = await getUser();
  return u ? prisma.project.findFirst({ where: { id, ...projectScope(u) }, include: { manager: true } }) : null;
});
export async function requireProject(_u: SessionUser, id: string) {
  const p = await loadProject(id);
  if (!p) notFound();
  return p;
}

/** For actions: throws a user-facing error. */
export async function assertProject(u: SessionUser, id: string) {
  const p = await getProject(u, id);
  if (!p) throw new UserError("You don't have access to that project.");
  return p;
}
/** Day-to-day operations: projects, tasks, workforce, materials, procurement, inventory, documents, safety, inspections. */
export function assertManager(u: SessionUser) {
  assertCap(u, "manage_operations", "You don't have permission to manage operations.");
}
/** Site activity (capture, attendance, stock) is for anyone with that capability; accountants lack it by default. */
export function assertOperations(u: SessionUser) {
  assertCap(u, "record_site_activity", "You don't have permission to record site activity.");
}
/** Pages that only operations managers use: everyone else gets a 404 (nav hides them too). */
export function requireManagerPage(u: SessionUser, cap: Capability = "manage_operations") {
  if (!hasCap(u, cap)) notFound();
}
