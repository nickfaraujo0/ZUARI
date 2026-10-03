import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { projectScope, requireManagerPage } from "@/lib/access";
import { answerRfi, setRfiClosed } from "@/actions/rfis";
import { ActionForm } from "@/components/forms";
import { Card, CardHead, Chip, Field, inputCls, PageHeader } from "@/components/ui";
import { fmtDate, RFI_STATUS, RFI_TONE } from "@/lib/utils";

export const metadata = { title: "RFI" };

export default async function RfiDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  requireManagerPage(u);
  const r = await prisma.rfi.findFirst({ where: { id: (await params).id, companyId: u.companyId, project: projectScope(u) }, include: { project: { select: { name: true } }, raisedBy: { select: { name: true } }, answeredBy: { select: { name: true } } } });
  if (!r) notFound();
  const rows: [string, string][] = [["Project", r.project.name], ["Directed to", r.directedTo], ["Raised by", `${r.raisedBy.name} · ${fmtDate(r.createdAt)}`], ["Answer needed by", r.dueDate ? fmtDate(r.dueDate) : "No date set"]];
  const flags = [r.costImpact && "May affect cost", r.scheduleImpact && "May delay work"].filter(Boolean) as string[];
  const close = (closed: "yes" | "no", label: string) => (
    <ActionForm action={setRfiClosed} hideSubmit><input type="hidden" name="id" value={r.id} /><input type="hidden" name="closed" value={closed} /><button className="h-10 rounded-lg border border-line px-4 text-sm font-medium hover:bg-stone-50">{label}</button></ActionForm>
  );
  return (
    <>
      <PageHeader title={r.number} sub={r.subject} actions={<Link href="/rfis" className="text-sm text-river hover:underline">← All RFIs</Link>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card>
            <CardHead title="Question" action={<Chip tone={RFI_TONE[r.status]}>{RFI_STATUS[r.status]}</Chip>} />
            <div className="space-y-3 border-t border-line/70 p-5 text-sm"><p className="whitespace-pre-line">{r.question}</p>{flags.length > 0 && <p className="text-xs font-medium text-amber-700">{flags.join(" · ")}</p>}</div>
          </Card>
          {r.answer && (
            <Card>
              <CardHead title="Answer" sub={`Recorded by ${r.answeredBy?.name ?? "a former team member"}${r.answeredAt ? ` · ${fmtDate(r.answeredAt)}` : ""}`} />
              <p className="whitespace-pre-line border-t border-line/70 p-5 text-sm">{r.answer}</p>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card className="space-y-3 p-5 text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><span className="text-muted">{k}</span><span className="text-right font-medium">{v}</span></div>)}</Card>
          {r.status !== "CLOSED" && (
            <Card className="p-5">
              <h2 className="mb-3 text-[15px] font-semibold">{r.answer ? "Edit the answer" : "Record the answer"}</h2>
              <ActionForm action={answerRfi} submit="Save answer" className="space-y-3">
                <input type="hidden" name="id" value={r.id} />
                <Field label="What did they say?"><textarea name="answer" required rows={4} maxLength={4000} defaultValue={r.answer ?? ""} className={`${inputCls} h-auto py-2`} /></Field>
              </ActionForm>
            </Card>
          )}
          {r.status === "ANSWERED" && close("yes", "Close RFI")}
          {r.status === "CLOSED" && close("no", "Reopen")}
        </div>
      </div>
    </>
  );
}
