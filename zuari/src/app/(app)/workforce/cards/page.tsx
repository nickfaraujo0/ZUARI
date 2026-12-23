import Link from "next/link";
import QRCode from "qrcode";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap, requireManagerPage } from "@/lib/access";
import { reissueCard } from "@/actions/workforce";
import { cardPayload } from "@/lib/attendance-card";
import { ActionForm } from "@/components/forms";
import { PrintButton } from "@/components/print-button";
import { Select } from "@/components/ui";

export const metadata = { title: "Worker ID cards" };

/** Printable QR ID cards, credit-card size, about eight to an A4 sheet. Cut them out and laminate them. */
export default async function WorkerCards({ searchParams }: { searchParams: Promise<{ contractor?: string; worker?: string }> }) {
  const u = await requireUser();
  requireManagerPage(u);
  const sp = await searchParams;
  const [company, contractors, workers] = await Promise.all([
    prisma.company.findUnique({ where: { id: u.companyId }, select: { name: true } }),
    prisma.contractor.findMany({ where: { companyId: u.companyId, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.worker.findMany({
      where: { companyId: u.companyId, active: true, ...(sp.worker ? { id: sp.worker } : sp.contractor === "direct" ? { contractorId: null } : sp.contractor ? { contractorId: sp.contractor } : {}) },
      include: { contractor: { select: { name: true } } }, orderBy: { name: "asc" },
    }),
  ]);
  const qr = await Promise.all(workers.map((w) => QRCode.toString(cardPayload(w.cardCode), { type: "svg", margin: 0, errorCorrectionLevel: "M" })));
  const canReissue = hasCap(u, "manage_operations");
  return (
    <div className="mx-auto max-w-[210mm]">
      <div className="mb-6 space-y-4 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><Link href="/workforce" className="text-sm text-river hover:underline">← Workforce</Link><h1 className="mt-1 font-serif text-4xl font-semibold text-river-deep">Worker ID cards</h1>
            <p className="mt-1 max-w-xl text-sm text-muted">Print, cut out and laminate. Supervisors scan these in ZUARI Site to mark attendance with a photo and location. If a card is lost, issue a new one: the old card stops working.</p></div>
          <PrintButton />
        </div>
        <form className="flex flex-wrap items-end gap-3">
          <label className="text-[11px] text-muted">Contractor<Select name="contractor" defaultValue={sp.contractor} placeholder="All workers" options={[{ value: "direct", label: "Direct employees" }, ...contractors.map((c) => ({ value: c.id, label: c.name }))]} className="mt-1 h-9 w-56" /></label>
          <button className="h-9 rounded-lg bg-river px-4 text-sm font-medium text-ivory">Show</button>
          <span className="pb-2 text-sm text-muted">{workers.length} card{workers.length === 1 ? "" : "s"}</span>
        </form>
      </div>
      {!workers.length ? <p className="rounded-xl border border-dashed border-line bg-white p-8 text-center text-sm text-muted">No active workers match.</p> : (
        <div className="grid grid-cols-2 justify-items-center gap-[4mm] print:gap-[3mm]">
          {workers.map((w, i) => (
            <div key={w.id} className="break-inside-avoid">
              <div className="flex h-[54mm] w-[85.6mm] overflow-hidden rounded-[3mm] border border-charcoal/30 bg-white text-charcoal">
                <div className="flex min-w-0 flex-1 flex-col justify-between p-[3.5mm]">
                  <div><p className="line-clamp-2 text-[7pt] font-semibold uppercase leading-tight tracking-[0.12em] text-river">{company?.name ?? "ZUARI"}</p><p className="text-[6pt] uppercase tracking-[0.2em] text-muted">Worker ID</p></div>
                  <div className="min-w-0"><p className="line-clamp-2 text-[13pt] font-semibold leading-tight">{w.name}</p><p className="mt-0.5 truncate text-[8pt]">{w.trade}</p><p className="truncate text-[7pt] text-muted">{w.contractor?.name ?? "Direct employee"}</p></div>
                  <p className="font-mono text-[6pt] text-muted">ID ···{w.cardCode.slice(-6).toUpperCase()}</p>
                </div>
                <div className="flex w-[40mm] shrink-0 items-center justify-center bg-white p-[3mm] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qr[i] }} />
              </div>
              {canReissue && (
                <details className="mt-1 text-xs print:hidden"><summary className="cursor-pointer text-muted">Lost card?</summary>
                  <ActionForm action={reissueCard} submit="Issue a new card" size="sm" variant="secondary" className="mt-2"><input type="hidden" name="id" value={w.id} /><p className="mb-2 text-muted">The current card for {w.name} will stop working.</p></ActionForm>
                </details>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
