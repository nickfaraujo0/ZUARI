import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap, projectScope } from "@/lib/access";
import { createChangeOrder } from "@/actions/changeorders";
import { ActionForm } from "@/components/forms";
import { Card, CardHead, Chip, Field, inputCls, PageHeader, Select } from "@/components/ui";
import { CO_STATUS, CO_TONE, EXPENSE_CATEGORY, fmtShort, signed } from "@/lib/utils";

export const metadata = { title: "Change orders" };

export default async function ChangeOrders({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const u = await requireUser();
  const canRaise = hasCap(u, "manage_operations");
  if (!canRaise && !hasCap(u, "approve_change_orders")) notFound();
  const { status } = await searchParams;
  const filter = status && status in CO_STATUS ? (status as keyof typeof CO_STATUS) : undefined;
  const [all, projects] = await Promise.all([
    prisma.changeOrder.findMany({ where: { companyId: u.companyId, project: projectScope(u) }, include: { project: { select: { name: true } }, requestedBy: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
    canRaise ? prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);
  const rows = filter ? all.filter((c) => c.status === filter) : all;
  const pending = all.filter((c) => c.status === "PENDING"), approved = all.filter((c) => c.status === "APPROVED");
  const sum = (l: typeof all) => l.reduce((s, c) => s + Number(c.amount), 0);
  const stats = [["Awaiting decision", String(pending.length), signed(sum(pending))], ["Approved cost", signed(sum(approved)), `${approved.length} orders`], ["Approved delay", `${approved.reduce((s, c) => s + c.daysImpact, 0)} days`, "added to schedules"]];
  return (
    <>
      <PageHeader title="Change orders" sub="Priced scope changes. Approving one adds its cost to the project budget." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">{stats.map(([l, v, s]) => <Card key={l} className="p-5"><p className="text-xs text-muted">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{v}</p><p className="text-xs text-muted">{s}</p></Card>)}</div>
          <Card>
            <CardHead title="All change orders" action={<div className="flex gap-1 text-xs">{[["", "All"], ...Object.entries(CO_STATUS)].map(([k, l]) => <Link key={k} href={k ? `?status=${k}` : "?"} className={`rounded-full px-2.5 py-1 ${(filter ?? "") === k ? "bg-river text-ivory" : "text-muted hover:bg-stone-100"}`}>{l}</Link>)}</div>} />
            {rows.length ? (
              <ul className="divide-y divide-line/70 border-t border-line/70">
                {rows.map((c) => (
                  <li key={c.id}><Link href={`/change-orders/${c.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-stone-50">
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{c.number} · {c.title}</p><p className="truncate text-xs text-muted">{c.project.name} · {c.requestedBy.name} · {fmtShort(c.createdAt)}{c.daysImpact ? ` · ${c.daysImpact > 0 ? "+" : ""}${c.daysImpact} days` : ""}</p></div>
                    <span className={`text-sm font-semibold tabular-nums ${Number(c.amount) < 0 ? "text-emerald-700" : ""}`}>{signed(Number(c.amount))}</span>
                    <Chip tone={CO_TONE[c.status]}>{CO_STATUS[c.status]}</Chip>
                  </Link></li>
                ))}
              </ul>
            ) : <p className="border-t border-line/70 px-5 py-8 text-center text-sm text-muted">{all.length ? "Nothing with that status." : "No change orders yet. Raise one when the client or site asks for something outside the original scope."}</p>}
          </Card>
        </div>
        {canRaise && (
          <Card className="h-fit p-5">
            <h2 className="mb-1 text-[15px] font-semibold">Raise a change order</h2>
            <p className="mb-4 text-xs text-muted">Use a negative amount for a saving (deductive change).</p>
            <ActionForm action={createChangeOrder} submit="Submit for approval" className="space-y-3">
              <Field label="Project"><Select name="projectId" required placeholder="Choose…" options={projects.map((p) => ({ value: p.id, label: p.name }))} /></Field>
              <Field label="What is changing?"><input name="title" required maxLength={120} placeholder="e.g. Upgrade to vitrified flooring, Block B" className={inputCls} /></Field>
              <Field label="Details (optional)"><textarea name="description" rows={3} maxLength={2000} className={`${inputCls} h-auto py-2`} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Cost impact (₹)"><input name="amount" type="number" step="0.01" required placeholder="250000" className={inputCls} /></Field>
                <Field label="Schedule impact (days)"><input name="daysImpact" type="number" step="1" defaultValue={0} className={inputCls} /></Field>
              </div>
              <Field label="Budget category"><Select name="category" defaultValue="OTHER" options={Object.entries(EXPENSE_CATEGORY).map(([value, label]) => ({ value, label }))} /></Field>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
