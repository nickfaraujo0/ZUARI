import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap, projectScope } from "@/lib/access";
import { decideChangeOrder } from "@/actions/changeorders";
import { ActionForm } from "@/components/forms";
import { Card, CardHead, Chip, Field, inputCls, PageHeader } from "@/components/ui";
import { CO_STATUS, CO_TONE, EXPENSE_CATEGORY, fmtDate, signed } from "@/lib/utils";

export const metadata = { title: "Change order" };

export default async function ChangeOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (!hasCap(u, "manage_operations") && !hasCap(u, "approve_change_orders")) notFound();
  const co = await prisma.changeOrder.findFirst({ where: { id: (await params).id, companyId: u.companyId, project: projectScope(u) }, include: { project: { select: { id: true, name: true } }, requestedBy: { select: { name: true } }, decidedBy: { select: { name: true } } } });
  if (!co) notFound();
  const canDecide = co.status === "PENDING" && hasCap(u, "approve_change_orders");
  const rows: [string, string][] = [["Project", co.project.name], ["Raised by", `${co.requestedBy.name} · ${fmtDate(co.createdAt)}`], ["Budget category", EXPENSE_CATEGORY[co.category]], ["Cost impact", signed(Number(co.amount))], ["Schedule impact", co.daysImpact ? `${co.daysImpact > 0 ? "+" : ""}${co.daysImpact} days` : "None"]];
  return (
    <>
      <PageHeader title={co.number} sub={co.title} actions={<Link href="/change-orders" className="text-sm text-river hover:underline">← All change orders</Link>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHead title="Details" action={<Chip tone={CO_TONE[co.status]}>{CO_STATUS[co.status]}</Chip>} />
          <dl className="space-y-3 border-t border-line/70 p-5 text-sm">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
            {co.description && <p className="whitespace-pre-line border-t border-line pt-3 text-muted">{co.description}</p>}
          </dl>
        </Card>
        <div className="space-y-6">
          {co.status !== "PENDING" && (
            <Card className="space-y-1 p-5 text-sm">
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted">Decision</p>
              <p className="font-medium">{CO_STATUS[co.status]} by {co.decidedBy?.name ?? "someone who has since left"}{co.decidedAt ? ` · ${fmtDate(co.decidedAt)}` : ""}</p>
              {co.decisionNote && <p className="text-muted">{co.decisionNote}</p>}
              {co.status === "APPROVED" && Number(co.amount) !== 0 && <p className="pt-2 text-xs text-muted">{signed(Number(co.amount))} was applied to the project budget, with a planned line &ldquo;{co.number} · {co.title}&rdquo;.</p>}
            </Card>
          )}
          {canDecide && (
            <Card className="p-5">
              <h2 className="mb-3 text-[15px] font-semibold">Decide</h2>
              <ActionForm action={decideChangeOrder} hideSubmit className="space-y-3">
                <input type="hidden" name="id" value={co.id} />
                <Field label="Note (required to reject)"><textarea name="note" rows={3} maxLength={500} className={`${inputCls} h-auto py-2`} /></Field>
                <div className="flex gap-2">
                  <button name="decision" value="APPROVE" className="h-10 flex-1 rounded-lg bg-river text-sm font-medium text-ivory">Approve</button>
                  <button name="decision" value="REJECT" className="h-10 flex-1 rounded-lg border border-red-200 text-sm font-medium text-red-700">Reject</button>
                </div>
              </ActionForm>
            </Card>
          )}
          {co.status === "PENDING" && !canDecide && <Card className="p-5 text-sm text-muted">Waiting for approval.</Card>}
        </div>
      </div>
    </>
  );
}
