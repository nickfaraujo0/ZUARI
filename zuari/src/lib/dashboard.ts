import "server-only";
import { prisma } from "./db";
import { billTotals } from "./bills";
import { stockFor } from "./materials";
import { financeFor } from "./finance";
import { hasCap, hasFinanceAccess, projectScope } from "./access";
import type { SessionUser } from "./auth";
import { addDays, startOfToday } from "./utils";

export type WaitingKind = "po" | "expense" | "bill" | "request" | "pay" | "change";
export type Waiting = { key: string; kind: WaitingKind; label: string; title: string; sub: string; amount?: number; since: Date; href: string };

/** Things that are stuck until this person acts: approvals for the Director, material requests for managers, payments for finance. */
export async function waitingOnYou(u: SessionUser, ids: string[]): Promise<Waiting[]> {
  const co = u.companyId, out: Waiting[] = [];
  const [pos, exps, bills, reqs, toPay, changes] = await Promise.all([
    hasCap(u, "approve_purchase_orders") ? prisma.purchaseOrder.findMany({ where: { companyId: co, projectId: { in: ids }, status: "DRAFT" }, include: { lines: true, supplier: { select: { name: true } }, project: { select: { name: true } } } }) : [],
    hasCap(u, "approve_expenses") ? prisma.expense.findMany({ where: { companyId: co, projectId: { in: ids }, status: "PENDING" }, include: { project: { select: { name: true } } } }) : [],
    hasCap(u, "certify_bills") ? prisma.rABill.findMany({ where: { companyId: co, projectId: { in: ids }, status: "SUBMITTED" }, include: { lines: true, contractor: { select: { name: true } }, project: { select: { name: true } } } }) : [],
    hasCap(u, "manage_operations") ? prisma.materialRequest.findMany({ where: { companyId: co, projectId: { in: ids }, status: "REQUESTED" }, include: { material: true, project: { select: { name: true } }, requestedBy: { select: { name: true } } } }) : [],
    hasCap(u, "record_payments") ? prisma.expense.findMany({ where: { companyId: co, projectId: { in: ids }, status: "APPROVED" }, include: { project: { select: { name: true } } } }) : [],
    hasCap(u, "approve_change_orders") ? prisma.changeOrder.findMany({ where: { companyId: co, projectId: { in: ids }, status: "PENDING" }, include: { project: { select: { name: true } }, requestedBy: { select: { name: true } } } }) : [],
  ]);
  for (const p of pos) out.push({ key: p.id, kind: "po", label: "Purchase order", title: `${p.number} · ${p.supplier.name}`, sub: p.project.name, amount: p.lines.reduce((s, l) => s + l.quantity * Number(l.rate), 0), since: p.createdAt, href: `/procurement/${p.id}` });
  for (const e of exps) out.push({ key: e.id, kind: "expense", label: "Expense", title: e.description, sub: e.project.name, amount: Number(e.amount), since: e.createdAt, href: "/expenses" });
  for (const b of bills) out.push({ key: b.id, kind: "bill", label: "Contractor bill", title: `${b.number} · ${b.contractor.name}`, sub: b.project.name, amount: billTotals(b.lines.map((l) => ({ quantity: l.quantity, rate: Number(l.rate) })), b.retentionPct, b.tdsPct, b.gstPct).net, since: b.createdAt, href: `/bills/${b.id}` });
  for (const r of reqs) out.push({ key: r.id, kind: "request", label: "Material request", title: `${r.quantity} ${r.material.unit} ${r.material.name}`, sub: `${r.project.name} · ${r.requestedBy.name}`, since: r.createdAt, href: "/materials" });
  for (const e of toPay) out.push({ key: e.id, kind: "pay", label: "Ready to pay", title: e.description, sub: e.project.name, amount: Number(e.amount), since: e.createdAt, href: "/payments" });
  for (const c of changes) out.push({ key: c.id, kind: "change", label: "Change order", title: `${c.number} · ${c.title}`, sub: `${c.project.name} · ${c.requestedBy.name}${c.daysImpact ? ` · ${c.daysImpact > 0 ? "+" : ""}${c.daysImpact} days` : ""}`, amount: Number(c.amount), since: c.createdAt, href: `/change-orders/${c.id}` });
  return out.sort((a, b) => a.since.getTime() - b.since.getTime()); // longest-waiting first
}

/** Budget position per project (finance roles only). */
export async function budgetRows(u: SessionUser, projects: { id: string; name: string; budget: unknown }[]) {
  if (!hasFinanceAccess(u) || !projects.length) return [];
  const fin = await financeFor(u.companyId, projects);
  return projects.map((p) => { const f = fin.get(p.id)!; const used = f.budget > 0 ? (f.spent + f.committed) / f.budget : 0; return { id: p.id, name: p.name, ...f, used }; }).filter((r) => r.budget > 0).sort((a, b) => b.used - a.used);
}

/** Quality, safety and stock signals across the projects this person can see. */
export async function siteHealth(u: SessionUser, ids: string[]) {
  const co = u.companyId, since30 = addDays(startOfToday(), -30);
  const [failed, reinspected, snags, safety, lastIncident, delays, materials] = await Promise.all([
    prisma.inspection.findMany({ where: { companyId: co, projectId: { in: ids }, status: "FAILED" }, select: { id: true } }),
    prisma.inspection.findMany({ where: { companyId: co, projectId: { in: ids }, parentId: { not: null } }, select: { parentId: true } }),
    prisma.issue.count({ where: { companyId: co, projectId: { in: ids }, inspectionItemId: { not: null }, status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } } }),
    prisma.safetyIncident.count({ where: { companyId: co, projectId: { in: ids }, closed: false, kind: { in: ["INCIDENT", "HAZARD"] } } }),
    prisma.safetyIncident.findFirst({ where: { companyId: co, projectId: { in: ids }, kind: "INCIDENT" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.delayLog.aggregate({ where: { companyId: co, projectId: { in: ids }, date: { gte: since30 } }, _sum: { days: true } }),
    prisma.material.findMany({ where: { companyId: co, active: true, reorderLevel: { gt: 0 } }, select: { id: true, reorderLevel: true } }),
  ]);
  const redone = new Set(reinspected.map((r) => r.parentId));
  let low = 0;
  if (materials.length) {
    const active = await prisma.project.findMany({ where: { ...projectScope(u), status: "ACTIVE" }, select: { id: true } });
    const seen = new Set<string>();
    for (const p of active) { const s = await stockFor(co, p.id); for (const m of materials) { const st = s.get(m.id); if (st && st.stock <= m.reorderLevel) seen.add(m.id); } }
    low = seen.size;
  }
  const days = lastIncident ? Math.floor((startOfToday().getTime() - lastIncident.createdAt.getTime()) / 864e5) : null;
  return { failedInspections: failed.filter((i) => !redone.has(i.id)).length, snags, openSafety: safety, daysSinceIncident: days, delayDays: delays._sum.days ?? 0, lowStock: low };
}

/** Per active project: who turned up and whether the site sent anything today. */
export async function todayOnSite(u: SessionUser, projects: { id: string; name: string }[]) {
  if (!projects.length) return [];
  const today = startOfToday(), ids = projects.map((p) => p.id);
  const [att, photos, updates] = await Promise.all([
    prisma.attendance.groupBy({ by: ["projectId", "status"], where: { companyId: u.companyId, projectId: { in: ids }, date: today }, _count: true }),
    prisma.progressPhoto.groupBy({ by: ["projectId"], where: { companyId: u.companyId, projectId: { in: ids }, takenAt: { gte: today } }, _count: true }),
    prisma.activityLog.groupBy({ by: ["projectId"], where: { companyId: u.companyId, projectId: { in: ids }, type: "SITE_UPDATE", createdAt: { gte: today } }, _count: true }),
  ]);
  return projects.map((p) => {
    const a = att.filter((x) => x.projectId === p.id), n = (s: string) => a.find((x) => x.status === s)?._count ?? 0;
    return { ...p, present: n("PRESENT"), half: n("HALF"), absent: n("ABSENT"), photos: photos.find((x) => x.projectId === p.id)?._count ?? 0, updated: (updates.find((x) => x.projectId === p.id)?._count ?? 0) > 0 };
  });
}
