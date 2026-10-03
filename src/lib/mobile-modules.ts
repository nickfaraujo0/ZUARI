import "server-only";
import { prisma } from "./db";
import { billTotals } from "./bills";
import { financeFor } from "./finance";
import { waitingOnYou } from "./dashboard";
import { stockFor } from "./materials";
import { stockMap } from "./inventory";
import { docScope, hasCap, hasFinanceAccess, projectScope, taskScope } from "./access";
import type { SessionUser } from "./auth";
import { DOC_CATEGORY, BILL_STATUS, BILL_TONE, CO_STATUS, CO_TONE, EXPENSE_CATEGORY, EXPENSE_STATUS, EXPENSE_TONE, fmtDate, fmtShort, inr, ISSUE_STATUS, ISSUE_TONE, PO_STATUS, PO_TONE, RFI_STATUS, RFI_TONE, SEVERITY, signed, startOfToday, TASK_STATUS, TASK_TONE, type Tone } from "./utils";

// Server-driven native screens: each module returns rows and detail sections, and the phone app renders them with native lists.
export type Row = { id: string; module?: string; title: string; subtitle?: string; value?: string; badge?: { label: string; tone: Tone } };
export type Input = { name: string; label: string; type?: "text" | "select"; options?: { value: string; label: string }[]; required?: boolean; multiline?: boolean };
export type Action = { label: string; action: string; id: string; tone?: "primary" | "danger"; confirm?: string; inputs?: Input[]; params?: Record<string, string> };
export type Detail = { title: string; subtitle?: string; badge?: { label: string; tone: Tone }; sections: { label?: string; fields?: [string, string][]; text?: string; rows?: Row[] }[]; actions: Action[] };
export type Mod = { title: string; allow: (u: SessionUser) => boolean; filters?: { key: string; label: string }[]; empty: string; list: (u: SessionUser, filter: string) => Promise<Row[]>; detail?: (u: SessionUser, id: string) => Promise<Detail | null> };

const ops = (u: SessionUser) => hasCap(u, "manage_operations");
const co = (u: SessionUser) => ({ companyId: u.companyId, project: projectScope(u) });
const money = (n: number) => inr(n);
const METHODS = [["BANK_TRANSFER", "Bank transfer"], ["UPI", "UPI"], ["CHEQUE", "Cheque"], ["CASH", "Cash"]].map(([value, label]) => ({ value, label }));

export const MODULES: Record<string, Mod> = {
  approvals: {
    title: "Approvals", allow: () => true, empty: "Nothing is waiting on you.",
    async list(u) {
      const ids = (await prisma.project.findMany({ where: projectScope(u), select: { id: true } })).map((p) => p.id);
      const mod: Record<string, string | undefined> = { "Purchase order": "procurement", Expense: "expenses", "Ready to pay": "expenses", "Contractor bill": "bills" };
      return (await waitingOnYou(u, ids)).map((w) => ({ id: w.key, module: mod[w.label], title: w.title, subtitle: `${w.label} · ${w.sub}`, value: w.amount ? money(w.amount) : undefined }));
    },
  },
  projects: {
    title: "Projects", allow: () => true, empty: "No projects yet.", filters: [{ key: "", label: "Active" }, { key: "all", label: "All" }],
    async list(u, f) {
      const ps = await prisma.project.findMany({ where: { ...projectScope(u), ...(f === "all" ? {} : { status: { not: "COMPLETED" } }) }, orderBy: { createdAt: "asc" } });
      return ps.map((p) => ({ id: p.id, title: p.name, subtitle: `${p.location} · ${p.progress}% complete`, badge: { label: p.status.replace("_", " ").toLowerCase(), tone: p.status === "ACTIVE" ? "teal" : p.status === "COMPLETED" ? "green" : "grey" } }));
    },
    async detail(u, id) {
      const p = await prisma.project.findFirst({ where: { id, ...projectScope(u) } });
      if (!p) return null;
      const today = startOfToday();
      const [open, overdue, issues, activity, fin] = await Promise.all([
        prisma.task.count({ where: { projectId: id, status: { in: ["NOT_STARTED", "IN_PROGRESS"] } } }),
        prisma.task.count({ where: { projectId: id, status: { in: ["NOT_STARTED", "IN_PROGRESS"] }, dueDate: { lt: today } } }),
        prisma.issue.count({ where: { projectId: id, status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } } }),
        prisma.activityLog.findMany({ where: { projectId: id }, orderBy: { createdAt: "desc" }, take: 8 }),
        hasFinanceAccess(u) ? financeFor(u.companyId, [p]) : null,
      ]);
      const f = fin?.get(id);
      return {
        title: p.name, subtitle: p.location,
        sections: [
          { label: "Overview", fields: [["Progress", `${p.progress}%`], ["Status", p.status.replace("_", " ").toLowerCase()], ["Open tasks", String(open)], ["Overdue tasks", String(overdue)], ["Open issues", String(issues)]] },
          ...(f ? [{ label: "Money", fields: [["Budget", money(f.budget)], ["Spent", money(f.spent)], ["Committed", money(f.committed)], ["Remaining", signed(f.remaining)], ["Awaiting approval", money(f.pending)]] as [string, string][] }] : []),
          { label: "Recent activity", rows: activity.map((a) => ({ id: a.id, title: a.message, subtitle: `${fmtShort(a.createdAt)}${a.detail ? ` · ${a.detail}` : ""}` })) },
        ],
        actions: [],
      };
    },
  },
  tasks: {
    title: "Tasks", allow: ops, empty: "No tasks here.", filters: [{ key: "", label: "Active" }, { key: "overdue", label: "Overdue" }, { key: "done", label: "Completed" }],
    async list(u, f) {
      const today = startOfToday();
      const status = f === "done" ? ["COMPLETED", "VERIFIED"] : ["NOT_STARTED", "IN_PROGRESS"];
      const ts = await prisma.task.findMany({ where: { ...taskScope(u), status: { in: status as never }, ...(f === "overdue" ? { dueDate: { lt: today } } : {}) }, include: { project: { select: { name: true } }, assignee: { select: { name: true } } }, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }], take: 150 });
      return ts.map((t) => ({ id: t.id, title: t.title, subtitle: `${t.project.name}${t.assignee ? ` · ${t.assignee.name}` : ""}${t.dueDate ? ` · due ${fmtShort(t.dueDate)}` : ""}`, value: `${t.progress}%`, badge: { label: TASK_STATUS[t.status], tone: TASK_TONE[t.status] } }));
    },
    async detail(u, id) {
      const t = await prisma.task.findFirst({ where: { id, ...taskScope(u) }, include: { project: { select: { name: true } }, assignee: { select: { name: true } }, phase: { select: { name: true } } } });
      if (!t) return null;
      return { title: t.title, subtitle: t.project.name, badge: { label: TASK_STATUS[t.status], tone: TASK_TONE[t.status] }, sections: [{ fields: [["Progress", `${t.progress}%`], ["Assigned to", t.assignee?.name ?? "Unassigned"], ["Phase", t.phase?.name ?? "None"], ["Priority", t.priority.toLowerCase()], ["Due", t.dueDate ? fmtDate(t.dueDate) : "No date"]] }], actions: [] };
    },
  },
  procurement: {
    title: "Procurement", allow: () => true, empty: "No purchase orders.", filters: [{ key: "", label: "Open" }, { key: "DRAFT", label: "Draft" }, { key: "all", label: "All" }],
    async list(u, f) {
      const pos = await prisma.purchaseOrder.findMany({ where: { ...co(u), ...(f === "DRAFT" ? { status: "DRAFT" } : f === "all" ? {} : { status: { in: ["DRAFT", "APPROVED", "ORDERED"] } }) }, include: { lines: true, supplier: { select: { name: true } }, project: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
      return pos.map((p) => ({ id: p.id, title: `${p.number} · ${p.supplier.name}`, subtitle: p.project.name, value: money(p.lines.reduce((s, l) => s + l.quantity * Number(l.rate), 0)), badge: { label: PO_STATUS[p.status], tone: PO_TONE[p.status] } }));
    },
    async detail(u, id) {
      const p = await prisma.purchaseOrder.findFirst({ where: { id, ...co(u) }, include: { lines: true, supplier: true, project: { select: { name: true } }, createdBy: { select: { name: true } } } });
      if (!p) return null;
      const total = p.lines.reduce((s, l) => s + l.quantity * Number(l.rate), 0);
      return {
        title: p.number, subtitle: `${p.supplier.name} · ${p.project.name}`, badge: { label: PO_STATUS[p.status], tone: PO_TONE[p.status] },
        sections: [
          { label: "Items", rows: [...p.lines.map((l) => ({ id: l.id, title: l.description, subtitle: `${l.quantity} ${l.unit} × ${money(Number(l.rate))}`, value: money(l.quantity * Number(l.rate)) })), { id: "total", title: "Total", value: money(total) }] },
          { fields: [["Raised by", p.createdBy.name], ["Order date", fmtDate(p.orderDate)], ["Expected", p.expectedDate ? fmtDate(p.expectedDate) : "Not set"]] },
        ],
        actions: p.status === "DRAFT" && hasCap(u, "approve_purchase_orders") ? [{ label: "Approve order", action: "approvePO", id: p.id }] : [],
      };
    },
  },
  expenses: {
    title: "Expenses", allow: hasFinanceAccess, empty: "No expenses.", filters: [{ key: "", label: "To act on" }, { key: "PENDING", label: "Pending" }, { key: "APPROVED", label: "Approved" }, { key: "PAID", label: "Paid" }],
    async list(u, f) {
      const es = await prisma.expense.findMany({ where: { ...co(u), ...(f ? { status: f as never } : { status: { in: ["PENDING", "APPROVED"] } }) }, include: { project: { select: { name: true } }, supplier: { select: { name: true } }, contractor: { select: { name: true } } }, orderBy: { date: "desc" }, take: 100 });
      return es.map((e) => ({ id: e.id, title: e.description, subtitle: `${e.supplier?.name ?? e.contractor?.name ?? EXPENSE_CATEGORY[e.category]} · ${e.project.name} · ${fmtShort(e.date)}`, value: money(Number(e.amount)), badge: { label: EXPENSE_STATUS[e.status], tone: EXPENSE_TONE[e.status] } }));
    },
    async detail(u, id) {
      const e = await prisma.expense.findFirst({ where: { id, ...co(u) }, include: { project: { select: { name: true } }, supplier: { select: { name: true } }, contractor: { select: { name: true } }, createdBy: { select: { name: true } } } });
      if (!e) return null;
      const actions: Action[] = [];
      if (e.status === "PENDING" && hasCap(u, "approve_expenses")) actions.push({ label: "Approve", action: "approveExpense", id: e.id });
      if (e.status === "APPROVED" && hasCap(u, "record_payments")) actions.push({ label: "Mark as paid", action: "payExpense", id: e.id, inputs: [{ name: "method", label: "Method", type: "select", options: METHODS, required: true }, { name: "reference", label: "Reference (optional)" }] });
      return { title: e.description, subtitle: e.project.name, badge: { label: EXPENSE_STATUS[e.status], tone: EXPENSE_TONE[e.status] }, sections: [{ fields: [["Amount", money(Number(e.amount))], ["Category", EXPENSE_CATEGORY[e.category]], ["Paid to", e.supplier?.name ?? e.contractor?.name ?? "n/a"], ["Invoice no.", e.invoiceNo ?? "n/a"], ["Date", fmtDate(e.date)], ["Recorded by", e.createdBy.name], ...(e.paidAt ? [["Paid on", fmtDate(e.paidAt)] as [string, string]] : [])] }], actions };
    },
  },
  bills: {
    title: "Contractor bills", allow: () => true, empty: "No contractor bills.", filters: [{ key: "", label: "Open" }, { key: "SUBMITTED", label: "Submitted" }, { key: "all", label: "All" }],
    async list(u, f) {
      const bs = await prisma.rABill.findMany({ where: { ...co(u), ...(f === "SUBMITTED" ? { status: "SUBMITTED" } : f === "all" ? {} : { status: { in: ["SUBMITTED", "CERTIFIED"] } }) }, include: { lines: true, contractor: { select: { name: true } }, project: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
      return bs.map((b) => ({ id: b.id, title: `${b.number} · ${b.contractor.name}`, subtitle: b.project.name, value: money(billTotals(b.lines.map((l) => ({ quantity: l.quantity, rate: Number(l.rate) })), b.retentionPct, b.tdsPct, b.gstPct).net), badge: { label: BILL_STATUS[b.status], tone: BILL_TONE[b.status] } }));
    },
    async detail(u, id) {
      const b = await prisma.rABill.findFirst({ where: { id, ...co(u) }, include: { lines: true, contractor: { select: { name: true } }, project: { select: { name: true } } } });
      if (!b) return null;
      const t = billTotals(b.lines.map((l) => ({ quantity: l.quantity, rate: Number(l.rate) })), b.retentionPct, b.tdsPct, b.gstPct);
      const actions: Action[] = [];
      if (b.status === "SUBMITTED" && hasCap(u, "certify_bills")) actions.push({ label: "Certify bill", action: "certifyBill", id: b.id });
      if ((b.status === "SUBMITTED" || b.status === "CERTIFIED") && hasCap(u, "certify_bills")) actions.push({ label: "Send back for changes", action: "reopenBill", id: b.id, tone: "danger", confirm: "Send this bill back to draft?" });
      if (b.status === "CERTIFIED" && hasCap(u, "record_payments")) actions.push({ label: "Raise invoice for payment", action: "invoiceBill", id: b.id });
      return { title: b.number, subtitle: `${b.contractor.name} · ${b.project.name}`, badge: { label: BILL_STATUS[b.status], tone: BILL_TONE[b.status] }, sections: [{ label: "Work billed", rows: b.lines.map((l) => ({ id: l.id, title: l.description, subtitle: `${l.quantity} × ${money(Number(l.rate))}`, value: money(l.quantity * Number(l.rate)) })) }, { label: "Totals", fields: [["Gross", money(t.gross)], [`GST ${b.gstPct}%`, money(t.gst)], [`Retention ${b.retentionPct}%`, `−${money(t.retention)}`], [`TDS ${b.tdsPct}%`, `−${money(t.tds)}`], ["Net payable", money(t.net)]] }], actions };
    },
  },
  "change-orders": {
    title: "Change orders", allow: (u) => ops(u) || hasCap(u, "approve_change_orders"), empty: "No change orders.", filters: [{ key: "", label: "Pending" }, { key: "all", label: "All" }],
    async list(u, f) {
      const cs = await prisma.changeOrder.findMany({ where: { ...co(u), ...(f === "all" ? {} : { status: "PENDING" }) }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
      return cs.map((c) => ({ id: c.id, title: `${c.number} · ${c.title}`, subtitle: `${c.project.name}${c.daysImpact ? ` · ${c.daysImpact > 0 ? "+" : ""}${c.daysImpact} days` : ""}`, value: signed(Number(c.amount)), badge: { label: CO_STATUS[c.status], tone: CO_TONE[c.status] } }));
    },
    async detail(u, id) {
      const c = await prisma.changeOrder.findFirst({ where: { id, ...co(u) }, include: { project: { select: { name: true } }, requestedBy: { select: { name: true } }, decidedBy: { select: { name: true } } } });
      if (!c) return null;
      const note: Input = { name: "note", label: "Note (required to reject)", multiline: true };
      return { title: c.number, subtitle: `${c.title} · ${c.project.name}`, badge: { label: CO_STATUS[c.status], tone: CO_TONE[c.status] }, sections: [{ fields: [["Cost impact", signed(Number(c.amount))], ["Schedule impact", c.daysImpact ? `${c.daysImpact > 0 ? "+" : ""}${c.daysImpact} days` : "None"], ["Category", EXPENSE_CATEGORY[c.category]], ["Raised by", c.requestedBy.name], ...(c.decidedBy ? [["Decided by", c.decidedBy.name] as [string, string]] : [])] }, ...(c.description ? [{ text: c.description }] : []), ...(c.decisionNote ? [{ label: "Decision note", text: c.decisionNote }] : [])], actions: c.status === "PENDING" && hasCap(u, "approve_change_orders") ? [{ label: "Approve", action: "decideChangeOrder", id: c.id, params: { decision: "APPROVE" }, inputs: [{ ...note, label: "Note (optional)" }] }, { label: "Reject", action: "decideChangeOrder", id: c.id, tone: "danger", params: { decision: "REJECT" }, inputs: [{ ...note, required: true }] }] : [] };
    },
  },
  rfis: {
    title: "RFIs", allow: ops, empty: "No RFIs.", filters: [{ key: "", label: "Open" }, { key: "ANSWERED", label: "Answered" }, { key: "all", label: "All" }],
    async list(u, f) {
      const rs = await prisma.rfi.findMany({ where: { ...co(u), ...(f === "ANSWERED" ? { status: "ANSWERED" } : f === "all" ? {} : { status: "OPEN" }) }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
      const today = startOfToday();
      return rs.map((r) => ({ id: r.id, title: `${r.number} · ${r.subject}`, subtitle: `${r.project.name} · to ${r.directedTo}${r.dueDate ? ` · due ${fmtShort(r.dueDate)}` : ""}`, badge: r.status === "OPEN" && r.dueDate && r.dueDate < today ? { label: "Overdue", tone: "red" as Tone } : { label: RFI_STATUS[r.status], tone: RFI_TONE[r.status] } }));
    },
    async detail(u, id) {
      const r = await prisma.rfi.findFirst({ where: { id, ...co(u) }, include: { project: { select: { name: true } }, raisedBy: { select: { name: true } } } });
      if (!r) return null;
      const actions: Action[] = [];
      if (r.status !== "CLOSED") actions.push({ label: r.answer ? "Edit the answer" : "Record the answer", action: "answerRfi", id: r.id, inputs: [{ name: "answer", label: "What did they say?", multiline: true, required: true }] });
      if (r.status === "ANSWERED") actions.push({ label: "Close RFI", action: "setRfiClosed", id: r.id, params: { closed: "yes" } });
      if (r.status === "CLOSED") actions.push({ label: "Reopen", action: "setRfiClosed", id: r.id, params: { closed: "no" } });
      return { title: r.number, subtitle: `${r.subject} · ${r.project.name}`, badge: { label: RFI_STATUS[r.status], tone: RFI_TONE[r.status] }, sections: [{ label: "Question", text: r.question }, ...(r.answer ? [{ label: "Answer", text: r.answer }] : []), { fields: [["Directed to", r.directedTo], ["Raised by", r.raisedBy.name], ["Answer needed by", r.dueDate ? fmtDate(r.dueDate) : "No date"]] }], actions };
    },
  },
  issues: {
    title: "Issues", allow: ops, empty: "No open issues.", filters: [{ key: "", label: "Open" }, { key: "all", label: "All" }],
    async list(u, f) {
      const is = await prisma.issue.findMany({ where: { ...co(u), ...(f === "all" ? {} : { status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } }) }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
      return is.map((i) => ({ id: i.id, title: i.title, subtitle: `${i.project.name} · ${SEVERITY[i.severity]} · ${fmtShort(i.createdAt)}`, badge: { label: ISSUE_STATUS[i.status], tone: ISSUE_TONE[i.status] } }));
    },
    async detail(u, id) {
      const i = await prisma.issue.findFirst({ where: { id, ...co(u) }, include: { project: { select: { name: true } }, reporter: { select: { name: true } }, assignee: { select: { name: true } } } });
      if (!i) return null;
      return { title: i.title, subtitle: i.project.name, badge: { label: ISSUE_STATUS[i.status], tone: ISSUE_TONE[i.status] }, sections: [...(i.description ? [{ text: i.description }] : []), { fields: [["Severity", SEVERITY[i.severity]], ["Reported by", i.reporter.name], ["Assigned to", i.assignee?.name ?? "Unassigned"], ["Location", [i.block, i.floor, i.area].filter(Boolean).join(" · ") || "Not given"], ["Raised", fmtDate(i.createdAt)]] }], actions: [] };
    },
  },
};

const activeProjects = (u: SessionUser) => prisma.project.findMany({ where: { ...projectScope(u), status: { not: "COMPLETED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
const qty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

MODULES.budget = {
  title: "Budget", allow: hasFinanceAccess, empty: "No project budgets set yet.",
  async list(u) {
    const ps = await prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true, budget: true }, orderBy: { name: "asc" } });
    const fin = await financeFor(u.companyId, ps);
    return ps.map((p) => { const f = fin.get(p.id)!, used = f.budget > 0 ? (f.spent + f.committed) / f.budget : 0; return { id: p.id, title: p.name, subtitle: `${money(f.spent + f.committed)} of ${money(f.budget)} used`, value: `${signed(f.remaining)} left`, badge: { label: `${Math.round(used * 100)}%`, tone: (used >= 1 ? "red" : used >= 0.85 ? "amber" : "green") as Tone } }; }).filter((r, i) => fin.get(ps[i].id)!.budget > 0);
  },
  async detail(u, id) {
    const p = await prisma.project.findFirst({ where: { id, ...projectScope(u) }, select: { id: true, name: true, budget: true } });
    if (!p) return null;
    const [fin, lines] = await Promise.all([financeFor(u.companyId, [p]), prisma.budgetLine.findMany({ where: { companyId: u.companyId, projectId: id }, orderBy: { createdAt: "asc" } })]);
    const f = fin.get(id)!;
    return {
      title: p.name, subtitle: "Budget position",
      sections: [
        { fields: [["Budget", money(f.budget)], ["Spent", money(f.spent)], ["Committed (open orders)", money(f.committed)], ["Remaining", signed(f.remaining)], ["Awaiting approval", money(f.pending)], ["Paid so far", money(f.paid)]] },
        { label: "By category", rows: Object.entries(f.byCategory).map(([k, v]) => ({ id: k, title: EXPENSE_CATEGORY[k as keyof typeof EXPENSE_CATEGORY] ?? k, subtitle: `Planned ${money(v.planned)}`, value: money(v.spent), badge: v.planned > 0 && v.spent > v.planned ? { label: "Over", tone: "red" as Tone } : undefined })) },
        { label: "Planned lines", rows: lines.map((l) => ({ id: l.id, title: l.name, subtitle: EXPENSE_CATEGORY[l.category], value: signed(Number(l.amount)) })) },
      ],
      actions: [],
    };
  },
};

MODULES.materials = {
  title: "Materials", allow: ops, empty: "No materials set up yet.", filters: [{ key: "", label: "All" }, { key: "low", label: "Low stock" }],
  async list(u, f) {
    const [mats, ps] = await Promise.all([prisma.material.findMany({ where: { companyId: u.companyId, active: true }, orderBy: { name: "asc" } }), activeProjects(u)]);
    const stocks = await Promise.all(ps.map((p) => stockFor(u.companyId, p.id)));
    const rows = mats.map((m) => {
      let total = 0, low = false;
      for (const s of stocks) { const e = s.get(m.id); if (e) { total += e.stock; if (m.reorderLevel > 0 && e.stock <= m.reorderLevel) low = true; } }
      return { m, total, low };
    }).filter((r) => f !== "low" || r.low);
    return rows.map(({ m, total, low }) => ({ id: m.id, title: m.name, subtitle: `${m.category ?? "Material"}${m.reorderLevel ? ` · reorder at ${qty(m.reorderLevel)}` : ""}`, value: `${qty(total)} ${m.unit}`, badge: low ? { label: "Low", tone: "amber" as Tone } : undefined }));
  },
  async detail(u, id) {
    const m = await prisma.material.findFirst({ where: { id, companyId: u.companyId } });
    if (!m) return null;
    const ps = await activeProjects(u);
    const rows: Row[] = [];
    for (const p of ps) { const e = (await stockFor(u.companyId, p.id)).get(id); if (e) rows.push({ id: p.id, title: p.name, subtitle: `Received ${qty(e.received)} · used ${qty(e.consumed)}${e.adjust ? ` · adjusted ${qty(e.adjust)}` : ""}`, value: `${qty(e.stock)} ${m.unit}`, badge: m.reorderLevel > 0 && e.stock <= m.reorderLevel ? { label: "Low", tone: "amber" as Tone } : undefined }); }
    return { title: m.name, subtitle: m.category ?? undefined, sections: [{ fields: [["Unit", m.unit], ["Reorder level", m.reorderLevel ? `${qty(m.reorderLevel)} ${m.unit}` : "Not set"]] }, { label: "Stock by project", rows }], actions: [] };
  },
};

MODULES.inventory = {
  title: "Tools & equipment", allow: (u) => ops(u) || hasFinanceAccess(u), empty: "No equipment recorded yet.",
  async list(u) {
    const [items, stock, visible] = await Promise.all([prisma.inventoryItem.findMany({ where: { companyId: u.companyId, active: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }), stockMap(u.companyId), prisma.project.findMany({ where: projectScope(u), select: { id: true } })]);
    const ok = new Set(visible.map((p) => `p:${p.id}`));
    return items.map((i) => {
      let total = 0, places = 0;
      for (const [k, q] of stock) { if (!k.startsWith(`${i.id}|`)) continue; const loc = k.split("|")[1]; if (loc.startsWith("p:") && !ok.has(loc)) continue; total += q; places++; }
      return { id: i.id, title: i.name, subtitle: `${i.category} · ${places} location${places === 1 ? "" : "s"}`, value: `${qty(total)} ${i.unit}` };
    });
  },
  async detail(u, id) {
    const i = await prisma.inventoryItem.findFirst({ where: { id, companyId: u.companyId } });
    if (!i) return null;
    const [stock, whs, ps] = await Promise.all([stockMap(u.companyId, { itemId: id }), prisma.warehouse.findMany({ where: { companyId: u.companyId }, select: { id: true, name: true } }), prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true } })]);
    const names = new Map<string, [string, string]>([...whs.map((w) => [`w:${w.id}`, [w.name, "Warehouse"]] as [string, [string, string]]), ...ps.map((p) => [`p:${p.id}`, [p.name, "Site"]] as [string, [string, string]])]);
    const rows: Row[] = [];
    let total = 0;
    for (const [k, q] of stock) { const n = names.get(k.split("|")[1]); if (n) { rows.push({ id: k, title: n[0], subtitle: n[1], value: `${qty(q)} ${i.unit}` }); total += q; } }
    return { title: i.name, subtitle: i.category, sections: [{ fields: [["Total", `${qty(total)} ${i.unit}`], ...(i.unitCost ? [["Unit cost", money(Number(i.unitCost))], ["Value", money(total * Number(i.unitCost))]] as [string, string][] : [])] }, { label: "Where it is", rows }], actions: [] };
  },
};

MODULES.documents = {
  title: "Documents", allow: () => true, empty: "No documents.", filters: [{ key: "", label: "All" }, ...["DRAWING", "CONTRACT", "BOQ", "INVOICE"].map((k) => ({ key: k, label: DOC_CATEGORY[k as keyof typeof DOC_CATEGORY] }))],
  async list(u, f) {
    const ds = await prisma.document.findMany({ where: { AND: [docScope(u), { companyId: u.companyId }, f ? { category: f as never } : {}] }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 150 });
    return ds.map((d) => ({ id: d.id, title: d.title, subtitle: `${DOC_CATEGORY[d.category]} · ${d.project.name}`, badge: { label: `v${d.currentVersion}`, tone: "grey" as Tone } }));
  },
  async detail(u, id) {
    const d = await prisma.document.findFirst({ where: { AND: [docScope(u), { id, companyId: u.companyId }] }, include: { project: { select: { name: true } }, versions: { orderBy: { version: "desc" }, include: { } } } });
    if (!d) return null;
    const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
    const latest = d.versions[0];
    return {
      title: d.title, subtitle: d.project.name,
      sections: [{ fields: [["Category", DOC_CATEGORY[d.category]], ["Current version", `v${d.currentVersion}`], ...(d.discipline ? [["Discipline", d.discipline] as [string, string]] : [])] }, { label: "Versions", rows: d.versions.map((v) => ({ id: v.id, title: `v${v.version} · ${v.filename}`, subtitle: `${fmtDate(v.createdAt)} · ${kb(v.size)}${v.note ? ` · ${v.note}` : ""}` })) }],
      actions: latest ? [{ label: "Open latest version", action: "download", id: latest.id, params: { url: `/api/documents/${latest.id}`, filename: latest.filename, mime: latest.mime } }] : [],
    };
  },
};
