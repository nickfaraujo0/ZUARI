import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { projectScope } from "@/lib/access";
import { AttendanceSheet } from "@/components/attendance-sheet";
import { CardScanner } from "@/components/card-scanner";
import { AttendanceNotify } from "@/components/attendance-notify";
import { sessionAt } from "@/lib/attendance-card";
import { SiteHeader } from "@/components/site-ui";
import { tFor } from "@/lib/i18n";
import { cn, fmtTime, startOfToday, toInputDate } from "@/lib/utils";

export const metadata = { title: "Attendance" };

export default async function SiteAttendance({ searchParams }: { searchParams: Promise<{ project?: string; mode?: string }> }) {
  const u = await requireUser();
  const tr = tFor(u.locale);
  const today = startOfToday();
  const projects = await prisma.project.findMany({ where: { ...projectScope(u), status: { not: "COMPLETED" } }, select: { id: true, name: true, latitude: true }, orderBy: { name: "asc" } });
  const sp = await searchParams;
  const pid = projects.find((p) => p.id === sp.project)?.id ?? projects[0]?.id;
  const project = projects.find((p) => p.id === pid);
  const list = sp.mode === "list";
  const session = sessionAt(new Date());
  const [workers, existing, notes] = await Promise.all([
    prisma.worker.findMany({ where: { companyId: u.companyId, active: true }, include: { contractor: { select: { name: true } } }, orderBy: { name: "asc" } }),
    pid ? prisma.attendance.findMany({ where: { companyId: u.companyId, projectId: pid, date: today } }) : [],
    pid ? prisma.notification.findMany({ where: { companyId: u.companyId, dedupeKey: { in: [`attendance:${pid}:${toInputDate(today)}:morning`, `attendance:${pid}:${toInputDate(today)}:evening`] } }, select: { dedupeKey: true, createdAt: true }, orderBy: { createdAt: "desc" } }) : [],
  ]);
  const sent = Object.fromEntries(notes.map((n) => [n.dedupeKey!.split(":").pop()!, fmtTime(n.createdAt)]));
  return (
    <>
      <SiteHeader title={tr("Today's attendance")} back="/site/more" />
      <div className="space-y-4 p-5">
        {projects.length > 1 && <div className="flex gap-2 overflow-x-auto">{projects.map((p) => <Link key={p.id} href={`?project=${p.id}${list ? "&mode=list" : ""}`} className={cn("shrink-0 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-inset", p.id === pid ? "bg-river text-ivory ring-river" : "bg-white ring-line")}>{p.name}</Link>)}</div>}
        {!pid ? <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-muted">You&apos;re not on an active project.</p>
          : !workers.length ? <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-muted">No workers have been added yet. Ask your project manager to add the workforce.</p>
          : list ? <>
              <Link href={`?project=${pid}`} className="block rounded-xl bg-white px-4 py-3 text-center text-sm font-medium text-river ring-1 ring-line">{tr("Scan ID cards instead (with photo and location)")}</Link>
              <AttendanceSheet loc={u.locale} mobile projectId={pid} date={toInputDate(today)} workers={workers} existing={Object.fromEntries(existing.map((a) => [a.workerId, { status: a.status, ot: a.overtimeHours }]))} />
              <AttendanceNotify projectId={pid} session={session} sentAt={sent[session]} disabled={!existing.length} />
            </>
          : <CardScanner key={pid} session={session} sent={sent} projectId={pid} projectName={project!.name} userId={u.id} hasSiteLocation={project!.latitude != null} total={workers.length}
              workers={workers.map((w) => ({ code: w.cardCode, name: w.name, trade: w.trade }))}
              marked={existing.filter((a) => a.status !== "ABSENT").sort((a, b) => (b.capturedAt ?? b.createdAt).getTime() - (a.capturedAt ?? a.createdAt).getTime()).flatMap((a) => { const w = workers.find((x) => x.id === a.workerId); return w ? [{ code: w.cardCode, status: a.fullStatus ?? a.status, time: fmtTime(a.capturedAt ?? a.createdAt), photo: Boolean(a.photoKey), out: a.outAt ? fmtTime(a.outAt) : undefined, pending: !!a.fullStatus }] : []; })} />}
      </div>
    </>
  );
}
