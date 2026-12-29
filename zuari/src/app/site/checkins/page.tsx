import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { projectScope } from "@/lib/access";
import { checkoutState, placeOf } from "@/lib/attendance-card";
import { CheckIns } from "@/components/check-ins";
import { SiteHeader } from "@/components/site-ui";
import { cn, fmtShort, startOfToday } from "@/lib/utils";
import { tFor } from "@/lib/i18n";

export const metadata = { title: "Check-ins" };

/** Today's ID card check-ins, ones that need a look first. Managers review; supervisors use Attendance to scan. */
export default async function SiteCheckins({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const u = await requireUser();
  const tr = tFor(u.locale);
  const sp = await searchParams;
  const projects = await prisma.project.findMany({ where: { ...projectScope(u), status: { in: ["ACTIVE", "PLANNING"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const ids = sp.project && projects.some((p) => p.id === sp.project) ? [sp.project] : projects.map((p) => p.id);
  const today = startOfToday();
  const rows = await prisma.attendance.findMany({
    where: { companyId: u.companyId, projectId: { in: ids }, date: today, ...(u.role === "CONTRACTOR" ? { markedById: u.id } : {}) },
    include: { worker: { select: { name: true, trade: true } } }, orderBy: { capturedAt: "desc" },
  });
  const cards = rows.filter((r) => r.method === "CARD");
  const now = new Date();
  const flag = (r: (typeof cards)[number]) => placeOf(r) === "off_site" || placeOf(r) === "no_gps" || r.cardInPhoto === false || checkoutState(r, now, today) === "overdue";
  const sorted = [...cards.filter(flag), ...cards.filter((r) => !flag(r))];
  const markers = cards.length ? await prisma.user.findMany({ where: { id: { in: [...new Set(cards.flatMap((r) => [r.markedById, r.confirmedById ?? ""]).filter(Boolean))] } }, select: { id: true, name: true } }) : [];
  return (
    <>
      <SiteHeader title={tr("Check-ins")} />
      <div className="space-y-4 p-5">
        {projects.length > 1 && (
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5">
            <Link href="/site/checkins" className={cn("shrink-0 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-inset", !sp.project ? "bg-river text-ivory ring-river" : "bg-white ring-line")}>{tr("All sites")}</Link>
            {projects.map((p) => <Link key={p.id} href={`?project=${p.id}`} className={cn("shrink-0 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-inset", p.id === sp.project ? "bg-river text-ivory ring-river" : "bg-white ring-line")}>{p.name}</Link>)}
          </div>
        )}
        <CheckIns rows={sorted} markers={Object.fromEntries(markers.map((m) => [m.id, m.name]))} manual={rows.filter((r) => r.method === "MANUAL" && r.status !== "ABSENT").length} day={fmtShort(today)} />
      </div>
    </>
  );
}
