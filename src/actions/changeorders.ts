"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { action, cuid, obj } from "@/lib/action";
import { assertCap, assertManager, assertProject, UserError } from "@/lib/access";
import { logActivity, notify } from "@/lib/services";
import { inr, signed } from "@/lib/utils";

const refresh = () => revalidatePath("/", "layout");
const CATEGORIES = ["LABOUR", "MATERIALS", "SUBCONTRACT", "EQUIPMENT", "OVERHEADS", "OTHER"] as const;

async function nextNumber(companyId: string) {
  const n = await prisma.changeOrder.count({ where: { companyId } });
  return `CO-${new Date().getFullYear()}-${String(n + 1).padStart(4, "0")}`;
}

export const createChangeOrder = action(async (u, fd) => {
  assertManager(u);
  const d = z.object({
    projectId: cuid("Project"), title: z.string().min(3, "Give the change a short title").max(120), description: z.string().max(2000).optional(),
    category: z.enum(CATEGORIES), amount: z.coerce.number({ error: "Enter the cost impact" }).refine(Number.isFinite, "Enter the cost impact").refine((n) => Math.abs(n) < 1e12, "Amount is too large"),
    daysImpact: z.coerce.number().int("Days must be a whole number").min(-365).max(3650).default(0),
  }).parse(obj(fd));
  const project = await assertProject(u, d.projectId);
  let co;
  for (let attempt = 0; attempt < 3 && !co; attempt++) {
    try {
      co = await prisma.changeOrder.create({ data: { companyId: u.companyId, projectId: project.id, number: await nextNumber(u.companyId), title: d.title, description: d.description, category: d.category, amount: d.amount, daysImpact: d.daysImpact, requestedById: u.id } });
    } catch (e) { if ((e as { code?: string }).code !== "P2002" || attempt === 2) throw e; }
  }
  if (!co) throw new UserError("Could not allocate a change order number, try again.");
  const approvers = await prisma.user.findMany({ where: { companyId: u.companyId, active: true, role: "DIRECTOR" }, select: { id: true } });
  await notify(u.companyId, approvers.map((a) => a.id).filter((id) => id !== u.id), { type: "CHANGE_ORDER", title: `${co.number} needs a decision`, body: `${co.title} · ${inr(d.amount)} · ${project.name}`, href: `/change-orders/${co.id}`, dedupeKey: `co:${co.id}` });
  await logActivity({ companyId: u.companyId, projectId: project.id, actorId: u.id, type: "CHANGE_ORDER", message: `${u.name} raised ${co.number}`, detail: `${co.title} · ${inr(d.amount)}` });
  refresh();
  redirect(`/change-orders/${co.id}`);
});

export const decideChangeOrder = action(async (u, fd) => {
  assertCap(u, "approve_change_orders", "Only people with Approve change orders can do that.");
  const d = z.object({ id: cuid("Change order"), decision: z.enum(["APPROVE", "REJECT"]), note: z.string().max(500).optional() }).parse(obj(fd));
  if (d.decision === "REJECT" && !d.note) throw new UserError("Say why it is being rejected.");
  const co = await prisma.changeOrder.findFirst({ where: { id: d.id, companyId: u.companyId } });
  if (!co) throw new UserError("Change order not found.");
  const project = await assertProject(u, co.projectId);
  const approve = d.decision === "APPROVE", amount = Number(co.amount);
  // Guarded update: two people deciding at once cannot both apply it (or add the budget line twice).
  const done = await prisma.$transaction(async (tx) => {
    const r = await tx.changeOrder.updateMany({ where: { id: co.id, status: "PENDING" }, data: { status: approve ? "APPROVED" : "REJECTED", decidedById: u.id, decidedAt: new Date(), decisionNote: d.note } });
    if (!r.count) return false;
    if (approve && amount !== 0) {
      // The project's total budget moves with the change, and a planned line records where the money goes.
      await tx.project.update({ where: { id: co.projectId }, data: { budget: { increment: amount } } });
      await tx.budgetLine.create({ data: { companyId: u.companyId, projectId: co.projectId, category: co.category, name: `${co.number} · ${co.title}`, amount } });
    }
    return true;
  });
  if (!done) throw new UserError("This change order has already been decided.");
  await notify(u.companyId, [co.requestedById].filter((id) => id !== u.id), { type: "CHANGE_ORDER", title: `${co.number} ${approve ? "approved" : "rejected"}`, body: d.note ?? co.title, href: `/change-orders/${co.id}`, dedupeKey: `co-decided:${co.id}` });
  await logActivity({ companyId: u.companyId, projectId: project.id, actorId: u.id, type: "CHANGE_ORDER", message: `${u.name} ${approve ? "approved" : "rejected"} ${co.number}`, detail: co.title });
  refresh();
  return { message: approve ? (amount !== 0 ? `Approved. Project budget changed by ${signed(amount)}.` : "Approved.") : "Rejected." };
});
