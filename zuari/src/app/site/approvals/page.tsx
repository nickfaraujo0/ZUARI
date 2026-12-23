import Link from "next/link";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { projectScope } from "@/lib/access";
import { waitingOnYou, type Waiting } from "@/lib/dashboard";
import { certifyBill, reopenBill } from "@/actions/bills";
import { decideChangeOrder } from "@/actions/changeorders";
import { decideRequest } from "@/actions/materials";
import { approvePO } from "@/actions/procurement";
import { approveExpense } from "@/actions/finance";
import { ActionForm, ConfirmSubmit } from "@/components/forms";
import { SiteHeader } from "@/components/site-ui";
import { inr, relative } from "@/lib/utils";
import { tFor } from "@/lib/i18n";

export const metadata = { title: "Approvals" };

const yes = "flex h-12 flex-1 items-center justify-center rounded-xl bg-river px-4 text-sm font-semibold text-ivory disabled:opacity-50";
const no = "flex h-12 flex-1 items-center justify-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-red-700 disabled:opacity-50";

/** One-tap decisions for directors and managers. Anything that needs the full record opens in the Command Center. */
export default async function Approvals() {
  const u = await requireUser();
  const tr = tFor(u.locale);
  const ids = (await prisma.project.findMany({ where: projectScope(u), select: { id: true } })).map((p) => p.id);
  const items = await waitingOnYou(u, ids);
  return (
    <>
      <SiteHeader title={tr("Approvals")} />
      <div className="space-y-3 p-5">
        {!items.length && (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center">
            <CheckCircle2 className="size-12 text-emerald-600" strokeWidth={1.5} />
            <p className="mt-3 text-lg font-semibold">{tr("Nothing waiting on you")}</p>
            <p className="mt-1 text-sm text-muted">{tr("New requests show up here and in your notifications.")}</p>
          </div>
        )}
        {items.map((w) => <Item key={`${w.kind}-${w.key}`} w={w} tr={tr} />)}
      </div>
    </>
  );
}

function Item({ w, tr }: { w: Waiting; tr: ReturnType<typeof tFor> }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-river">{tr(w.label)}</p>
          <p className="mt-0.5 text-base font-semibold leading-snug">{w.title}</p>
          <p className="text-sm text-muted">{w.sub} · {tr("waiting since")} {relative(w.since)}</p>
        </div>
        {w.amount != null && <p className="shrink-0 text-base font-semibold tabular-nums">{inr(w.amount)}</p>}
      </div>
      <div className="mt-4">{actions(w, tr)}</div>
      <Link href={w.href} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-muted"><ExternalLink className="size-3.5" />{tr("Full details in the Command Center")}</Link>
    </article>
  );
}

function actions(w: Waiting, tr: ReturnType<typeof tFor>) {
  const pair = (left: React.ReactNode, right?: React.ReactNode) => <div className="flex gap-2">{left}{right}</div>;
  switch (w.kind) {
    case "change":
      return (
        <div className="space-y-2">
          <ActionForm action={decideChangeOrder} hideSubmit>
            <input type="hidden" name="id" value={w.key} /><input type="hidden" name="decision" value="APPROVE" />
            <ConfirmSubmit message={`${tr("Approve")} ${w.title}? ${w.amount ? `${tr("The project budget increases by")} ${inr(w.amount)}.` : ""}`} className={`${yes} w-full`}>{tr("Approve")}</ConfirmSubmit>
          </ActionForm>
          <details className="rounded-xl border border-line">
            <summary className="flex h-12 cursor-pointer list-none items-center justify-center text-sm font-semibold text-red-700">{tr("Reject…")}</summary>
            <ActionForm action={decideChangeOrder} submit={tr("Reject change order")} variant="danger" size="lg" submitClass="w-full" className="p-3 pt-0">
              <input type="hidden" name="id" value={w.key} /><input type="hidden" name="decision" value="REJECT" />
              <textarea name="note" required rows={2} placeholder={tr("Why is it being rejected?")} className="w-full rounded-xl border border-line px-3 py-2 text-base" />
            </ActionForm>
          </details>
        </div>
      );
    case "bill":
      return pair(
        <ActionForm action={certifyBill} hideSubmit className="flex flex-1"><input type="hidden" name="id" value={w.key} /><ConfirmSubmit message={`${tr("Certify")} ${w.title} ${tr("for")} ${inr(w.amount ?? 0)}?`} className={yes}>{tr("Certify")}</ConfirmSubmit></ActionForm>,
        <ActionForm action={reopenBill} hideSubmit className="flex flex-1"><input type="hidden" name="id" value={w.key} /><ConfirmSubmit message={tr("Send this bill back to the project manager for changes?")} className={no}>{tr("Send back")}</ConfirmSubmit></ActionForm>,
      );
    case "request":
      return pair(
        <ActionForm action={decideRequest} hideSubmit className="flex flex-1"><input type="hidden" name="requestId" value={w.key} /><input type="hidden" name="decision" value="APPROVED" /><ConfirmSubmit message={`${tr("Approve")} ${w.title}?`} className={yes}>{tr("Approve")}</ConfirmSubmit></ActionForm>,
        <ActionForm action={decideRequest} hideSubmit className="flex flex-1"><input type="hidden" name="requestId" value={w.key} /><input type="hidden" name="decision" value="REJECTED" /><ConfirmSubmit message={`${tr("Decline")} ${w.title}?`} className={no}>{tr("Decline")}</ConfirmSubmit></ActionForm>,
      );
    case "po":
      return pair(<ActionForm action={approvePO} hideSubmit className="flex flex-1"><input type="hidden" name="poId" value={w.key} /><ConfirmSubmit message={`${tr("Approve")} ${w.title} ${tr("for")} ${inr(w.amount ?? 0)}?`} className={yes}>{tr("Approve order")}</ConfirmSubmit></ActionForm>);
    case "expense":
      return pair(<ActionForm action={approveExpense} hideSubmit className="flex flex-1"><input type="hidden" name="id" value={w.key} /><ConfirmSubmit message={`${tr("Approve")} ${inr(w.amount ?? 0)} — ${w.title}?`} className={yes}>{tr("Approve expense")}</ConfirmSubmit></ActionForm>);
    case "pay":
      return <Link href={w.href} className={`${yes} w-full`}>{tr("Record the payment")}</Link>;
  }
}
