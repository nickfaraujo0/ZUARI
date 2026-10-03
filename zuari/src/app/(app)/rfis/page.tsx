import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { projectScope, requireManagerPage } from "@/lib/access";
import { createRfi } from "@/actions/rfis";
import { ActionForm } from "@/components/forms";
import { Card, CardHead, Chip, Field, inputCls, PageHeader, Select } from "@/components/ui";
import { fmtShort, RFI_STATUS, RFI_TONE, startOfToday, toInputDate } from "@/lib/utils";

export const metadata = { title: "RFIs" };

export default async function Rfis({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const u = await requireUser();
  requireManagerPage(u);
  const { status } = await searchParams;
  const filter = status && status in RFI_STATUS ? (status as keyof typeof RFI_STATUS) : undefined;
  const [all, projects] = await Promise.all([
    prisma.rfi.findMany({ where: { companyId: u.companyId, project: projectScope(u) }, include: { project: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
    prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const today = startOfToday();
  const overdue = (r: (typeof all)[number]) => r.status === "OPEN" && r.dueDate && r.dueDate < today;
  const rows = filter ? all.filter((r) => r.status === filter) : all;
  const open = all.filter((r) => r.status === "OPEN");
  const stats = [["Open", String(open.length)], ["Overdue", String(open.filter(overdue).length)], ["Awaiting close-out", String(all.filter((r) => r.status === "ANSWERED").length)]];
  return (
    <>
      <PageHeader title="RFIs" sub="Formal questions to the architect, consultant or client, with a due date and a recorded answer." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">{stats.map(([l, v]) => <Card key={l} className="p-5"><p className="text-xs text-muted">{l}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${l === "Overdue" && v !== "0" ? "text-red-700" : ""}`}>{v}</p></Card>)}</div>
          <Card>
            <CardHead title="All RFIs" action={<div className="flex gap-1 text-xs">{[["", "All"], ...Object.entries(RFI_STATUS)].map(([k, l]) => <Link key={k} href={k ? `?status=${k}` : "?"} className={`rounded-full px-2.5 py-1 ${(filter ?? "") === k ? "bg-river text-ivory" : "text-muted hover:bg-stone-100"}`}>{l}</Link>)}</div>} />
            {rows.length ? (
              <ul className="divide-y divide-line/70 border-t border-line/70">
                {rows.map((r) => (
                  <li key={r.id}><Link href={`/rfis/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-stone-50">
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{r.number} · {r.subject}</p><p className="truncate text-xs text-muted">{r.project.name} · to {r.directedTo}{r.dueDate ? ` · due ${fmtShort(r.dueDate)}` : ""}</p></div>
                    {overdue(r) && <Chip tone="red">Overdue</Chip>}
                    {(r.costImpact || r.scheduleImpact) && <span className="hidden text-xs text-amber-700 sm:block">{[r.costImpact && "cost", r.scheduleImpact && "schedule"].filter(Boolean).join(" + ")}</span>}
                    <Chip tone={RFI_TONE[r.status]}>{RFI_STATUS[r.status]}</Chip>
                  </Link></li>
                ))}
              </ul>
            ) : <p className="border-t border-line/70 px-5 py-8 text-center text-sm text-muted">{all.length ? "Nothing with that status." : "No RFIs yet. Raise one when a drawing or spec needs a decision from the design team."}</p>}
          </Card>
        </div>
        <Card className="h-fit p-5">
          <h2 className="mb-4 text-[15px] font-semibold">Raise an RFI</h2>
          <ActionForm action={createRfi} submit="Raise RFI" className="space-y-3">
            <Field label="Project"><Select name="projectId" required placeholder="Choose…" options={projects.map((p) => ({ value: p.id, label: p.name }))} /></Field>
            <Field label="Subject"><input name="subject" required maxLength={140} placeholder="e.g. Beam B4 depth at gridline C" className={inputCls} /></Field>
            <Field label="Question"><textarea name="question" required rows={4} maxLength={4000} className={`${inputCls} h-auto py-2`} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Directed to"><input name="directedTo" required maxLength={100} placeholder="Structural consultant" className={inputCls} /></Field>
              <Field label="Answer needed by"><input type="date" name="dueDate" min={toInputDate(today)} className={inputCls} /></Field>
            </div>
            <div className="flex gap-5 text-sm"><label className="flex items-center gap-2"><input type="checkbox" name="costImpact" className="size-4 accent-[#123C36]" />May affect cost</label><label className="flex items-center gap-2"><input type="checkbox" name="scheduleImpact" className="size-4 accent-[#123C36]" />May delay work</label></div>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
