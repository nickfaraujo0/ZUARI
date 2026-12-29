import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowDownToLine, CalendarCheck, HardHat } from "lucide-react";
import { homeFor, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap, hasFinanceAccess, projectScope } from "@/lib/access";
import { attendanceReport, avgTime, MUSTER_MAX_DAYS, ON_TIME, PERIODS, resolveRange } from "@/lib/attendance-report";
import { SITE_RADIUS_M } from "@/lib/attendance-card";
import { HeadcountChart } from "@/components/attendance-chart";
import { Card, CardHead, Chip, EmptyState, inputCls, PageHeader, Select, Stat } from "@/components/ui";
import { cn, fmtDate, fmtShort, fmtTime, inr, num, pct, toInputDate } from "@/lib/utils";

export const metadata = { title: "Attendance" };

type SP = { site?: string; period?: string; from?: string; to?: string };
const wd = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "Asia/Kolkata" });
const dd = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" });

export default async function AttendancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await requireUser();
  if (!hasCap(u, "manage_operations") && !hasFinanceAccess(u)) notFound();
  const sp = await searchParams;
  // On a phone in the phone view (e.g. tapping a "Morning attendance" notification), show the phone report.
  if ((await homeFor(u)) === "/site" && u.role !== "ACCOUNTANT") redirect(`/site/attendance-report${sp.site ? `?site=${encodeURIComponent(sp.site)}` : ""}`);
  const projects = await prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true, status: true }, orderBy: [{ status: "asc" }, { name: "asc" }] });
  const site = projects.find((p) => p.id === sp.site);
  const range = resolveRange(sp);
  const r = await attendanceReport(u.companyId, projects, range, site?.id);

  const q = (over: Partial<SP>) => { const p = new URLSearchParams(); const m = { site: site?.id, period: range.period === "custom" ? undefined : range.period, from: range.period === "custom" ? toInputDate(range.from) : undefined, to: range.period === "custom" ? toInputDate(range.to) : undefined, ...over }; for (const [k, v] of Object.entries(m)) if (v) p.set(k, v); const s = p.toString(); return s ? `/attendance?${s}` : "/attendance"; };
  const csv = `/api/export/attendance?from=${toInputDate(range.from)}&to=${toInputDate(range.to)}`;
  const scopeLabel = site ? site.name : "All sites";
  const t = r.total;
  const cardShare = t.marked ? (t.card / t.marked) * 100 : 0;
  const step = range.days.length > 45 ? 7 : range.days.length > 16 ? 3 : 1;

  return (
    <>
      <PageHeader title="Attendance" sub="Who was on each site, day by day: headcount, absences, overtime, wages and ID card check-ins."
        actions={<div className="flex gap-2"><Link href="/workforce" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm font-medium hover:bg-stone-50"><HardHat className="size-4" />Mark attendance</Link><a href={csv} className="inline-flex h-9 items-center gap-2 rounded-lg bg-river px-3 text-sm font-medium text-ivory"><ArrowDownToLine className="size-4" />Download CSV</a></div>} />

      {/* Filters: one row above everything they control. */}
      <Card className="mb-6">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3 px-5 py-4">
          <div><p className="mb-1.5 text-[11px] text-muted">Period</p>
            <div className="flex flex-wrap gap-1.5">{Object.entries(PERIODS).map(([k, label]) => <Link key={k} href={q({ period: k, from: undefined, to: undefined })} aria-current={range.period === k ? "true" : undefined} className={cn("rounded-full border px-3 py-1.5 text-xs font-medium", range.period === k ? "border-river bg-river text-ivory" : "border-line bg-white hover:bg-stone-50")}>{label}</Link>)}</div></div>
          <form className="flex flex-wrap items-end gap-3" action="/attendance">
            <label className="flex flex-col text-[11px] text-muted">Site<Select name="site" defaultValue={site?.id ?? ""} placeholder="All sites" options={projects.map((p) => ({ value: p.id, label: p.name }))} className="mt-1 h-9 w-56" /></label>
            <label className="flex flex-col text-[11px] text-muted">From<input type="date" name="from" defaultValue={toInputDate(range.from)} max={toInputDate(range.to)} className={`${inputCls} mt-1 h-9 w-40`} /></label>
            <label className="flex flex-col text-[11px] text-muted">To<input type="date" name="to" defaultValue={toInputDate(range.to)} className={`${inputCls} mt-1 h-9 w-40`} /></label>
            <button className="h-9 rounded-lg bg-river px-4 text-sm font-medium text-ivory">Show</button>
          </form>
        </div>
        <p className="border-t border-line px-5 py-2.5 text-xs text-muted"><span className="font-medium text-charcoal">{scopeLabel}</span> · {fmtDate(range.from)} – {fmtDate(range.to)} · {r.workingDays} working days (Sundays off)</p>
      </Card>

      {!t.marked ? <Card><EmptyState icon={<CalendarCheck className="size-5" />} title="No attendance in this period" body="Mark attendance from Workforce or ZUARI Site, or pick a longer period." /></Card> : <>
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Worker-days" value={num(t.workerDays)} sub={`${r.workers} workers · half day = 0.5`} />
          <Stat label="On site per day" value={num(Math.round(r.avgPerDay * 10) / 10)} sub={`average · peak ${num(r.peak)}`} />
          <Stat label="Attendance rate" value={pct(r.rate)} sub={`${t.absent} absent · ${t.half} half days`} tone={r.rate < 80 ? "amber" : undefined} />
          <Stat label="Wages" value={inr(t.wages)} sub={`${num(t.ot)} h overtime, not included`} />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <Card>
              <CardHead title="On site each day" sub={`Worker-days on ${site ? site.name : "all sites"}. Hover a day for the breakdown.`} />
              <HeadcountChart days={r.days} peak={r.peak} step={step} sites={site ? [] : r.sites.map((s) => ({ id: s.id, name: s.name }))} />
            </Card>

            {!site && (
              <Card>
                <CardHead title="By site" sub="Open a site for its day-by-day register" />
                <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
                  <thead><tr className="border-y border-line bg-stone-50/60 text-left text-[11px] uppercase tracking-wider text-muted">{["Site", "Workers", "Worker-days", "Per day", "Rate", "Absent", "Overtime", "Wages", "By card", ""].map((h, i) => <th key={i} className={cn("px-3 py-2 font-medium", i === 0 && "pl-5", i > 0 && "text-right")}>{h}</th>)}</tr></thead>
                  <tbody>{r.sites.map((s) => { const days = r.days.filter((d) => (d.sites.get(s.id) ?? 0) > 0).length; const rate = s.marked ? (s.workerDays / s.marked) * 100 : 0; return (
                    <tr key={s.id} className="border-b border-line/70 last:border-0">
                      <td className="py-2.5 pl-5 pr-3"><Link href={q({ site: s.id })} className="font-medium hover:underline">{s.name}</Link><p className="text-xs text-muted">{s.last ? `Last marked ${fmtShort(s.last)}` : "Nothing marked"}</p></td>
                      <td className="px-3 text-right tabular-nums">{s.workers.size}</td>
                      <td className="px-3 text-right tabular-nums">{num(s.workerDays)}</td>
                      <td className="px-3 text-right tabular-nums">{days ? num(Math.round((s.workerDays / days) * 10) / 10) : "–"}</td>
                      <td className="px-3 text-right tabular-nums">{s.marked ? <span className={rate < 80 ? "font-medium text-amber-700" : ""}>{pct(rate)}</span> : "–"}</td>
                      <td className="px-3 text-right tabular-nums">{s.absent}</td>
                      <td className="px-3 text-right tabular-nums">{num(s.ot)} h</td>
                      <td className="px-3 text-right tabular-nums">{inr(s.wages)}</td>
                      <td className="px-3 text-right tabular-nums">{s.marked ? pct((s.card / s.marked) * 100) : "–"}</td>
                      <td className="pr-5 text-right"><Link href={q({ site: s.id })} className="text-xs font-medium text-river hover:underline">Register</Link></td>
                    </tr>); })}</tbody>
                  <tfoot><tr className="border-t border-line bg-stone-50/60 font-medium"><td className="py-2.5 pl-5">Total</td><td className="px-3 text-right tabular-nums">{r.workers}</td><td className="px-3 text-right tabular-nums">{num(t.workerDays)}</td><td className="px-3 text-right tabular-nums">{num(Math.round(r.avgPerDay * 10) / 10)}</td><td className="px-3 text-right tabular-nums">{pct(r.rate)}</td><td className="px-3 text-right tabular-nums">{t.absent}</td><td className="px-3 text-right tabular-nums">{num(t.ot)} h</td><td className="px-3 text-right tabular-nums">{inr(t.wages)}</td><td className="px-3 text-right tabular-nums">{pct(cardShare)}</td><td /></tr></tfoot>
                </table></div>
              </Card>
            )}
          </div>

          <div className="space-y-6">
            <Card>
              <CardHead title="ID card check-ins" sub={`${pct(cardShare)} of attendance was a card scan with photo and GPS`} />
              {t.card ? (
                <dl className="divide-y divide-line/70 border-t border-line/70 text-sm">
                  <Row label="Average check-in" value={avgTime(t.firstIn) ?? "–"} />
                  <Row label="Average check-out" value={avgTime(t.lastOut) ?? "–"} sub={`${t.out} of ${t.card} checked out`} />
                  <Row label="No evening check-out" value={t.noOut ? <Link href="/workforce" className="hover:underline"><Chip tone="amber">{t.noOut} counted as half day</Chip></Link> : <Chip tone="green">None</Chip>} />
                  <Row label={`On time (by ${ON_TIME.h}:${String(ON_TIME.m).padStart(2, "0")} am)`} value={t.onTime + t.late ? pct((t.onTime / (t.onTime + t.late)) * 100) : "–"} sub={`${t.late} late`} />
                  <Row label={`Outside the ${SITE_RADIUS_M} m site area`} value={t.outside ? <Chip tone="amber">{t.outside} to check</Chip> : <Chip tone="green">None</Chip>} />
                  <Row label="Marked from the list" value={String(t.marked - t.card)} sub="no photo or GPS" />
                </dl>
              ) : <p className="border-t border-line px-5 py-6 text-sm text-muted">No card check-ins in this period. Print ID cards from Workforce to start.</p>}
            </Card>
            <Card>
              <CardHead title="By trade" sub={scopeLabel} />
              <table className="w-full border-t border-line/70 text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-muted"><th className="px-5 py-2 font-medium">Trade</th><th className="px-2 text-right font-medium">Workers</th><th className="px-2 text-right font-medium">Days</th><th className="px-5 text-right font-medium">Wages</th></tr></thead>
                <tbody>{r.trades.map((x) => <tr key={x.trade} className="border-t border-line/70"><td className="px-5 py-2">{x.trade}</td><td className="px-2 text-right tabular-nums">{x.workers}</td><td className="px-2 text-right tabular-nums">{num(x.workerDays)}</td><td className="px-5 text-right tabular-nums">{inr(x.wages)}</td></tr>)}</tbody>
              </table>
            </Card>
            {!site && <Card className="p-5 text-sm text-muted"><p>Pick a site for its <span className="font-medium text-charcoal">attendance register</span>: every worker, every day, with days worked, overtime and wages.</p><div className="mt-3 flex flex-wrap gap-2">{r.sites.map((s) => <Link key={s.id} href={q({ site: s.id })} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-charcoal hover:bg-stone-50">{s.name}</Link>)}</div></Card>}
          </div>
        </div>
        {site && (
          <Card className="mt-6">
            <CardHead title="Attendance register" sub={`${site.name} · P present · ½ half day · A absent · + overtime`} />
            {range.days.length > MUSTER_MAX_DAYS ? <p className="border-t border-line px-5 py-6 text-sm text-muted">The day-by-day register shows up to {MUSTER_MAX_DAYS} days. Pick a month or a shorter period, or download the CSV.</p> : (
              <div className="overflow-x-auto border-t border-line"><table className="w-max min-w-full border-collapse text-xs">
                <thead><tr className="bg-stone-50/60 text-muted">
                  <th className="sticky left-0 z-10 w-52 bg-stone-50 px-4 py-2 text-left text-[11px] font-medium uppercase tracking-wider">Worker</th>
                  {range.days.map((d, i) => <th key={i} className={cn("w-7 px-0.5 py-1.5 text-center font-medium", isSun(d) && "bg-stone-100")}><span className="block text-[10px] font-normal">{wd(d)}</span>{dd(d)}</th>)}
                  {["Days", "OT h", "Wages"].map((h) => <th key={h} className="px-3 text-right text-[11px] font-medium uppercase tracking-wider">{h}</th>)}
                </tr></thead>
                <tbody>{r.register.map((w) => (
                  <tr key={w.id} className="border-t border-line/70">
                    <td className="sticky left-0 z-10 w-52 max-w-52 bg-white px-4 py-1.5"><p className="truncate text-[13px] font-medium">{w.name}</p><p className="truncate text-muted" title={w.contractor ?? undefined}>{w.trade} · {inr(w.rate)}/day{w.contractor ? ` · ${w.contractor}` : ""}</p></td>
                    {range.days.map((d, i) => { const a = w.cells.get(toInputDate(d)); const c = a?.status === "PRESENT" ? "P" : a?.status === "HALF" ? "½" : a?.status === "ABSENT" ? "A" : ""; return (
                      <td key={i} title={a ? `${w.name} · ${fmtShort(d)} · ${a.status === "PRESENT" ? "Present" : a.status === "HALF" ? "Half day" : "Absent"}${a.overtimeHours ? ` · ${a.overtimeHours} h overtime` : ""}${a.method === "CARD" ? ` · in ${a.capturedAt ? fmtTime(a.capturedAt) : "?"}${a.outAt ? `, out ${fmtTime(a.outAt)}` : a.fullStatus ? ", no check-out yet" : ""}` : ""}` : `${fmtShort(d)} · not marked`}
                        className={cn("h-9 text-center font-semibold", isSun(d) && "bg-stone-100", c === "P" && "text-river", c === "½" && "bg-sand-soft text-laterite", c === "A" && "bg-red-50 text-red-700", !c && "text-muted/40")}>
                        {c || "·"}{a && a.overtimeHours > 0 && <sup className="font-normal text-muted">+</sup>}
                      </td>); })}
                    <td className="px-3 text-right tabular-nums font-medium">{num(w.t.workerDays)}</td>
                    <td className="px-3 text-right tabular-nums">{w.t.ot ? num(w.t.ot) : "–"}</td>
                    <td className="px-3 pr-5 text-right tabular-nums">{inr(w.t.wages)}</td>
                  </tr>))}</tbody>
                <tfoot><tr className="border-t border-line bg-stone-50/60 font-medium">
                  <td className="sticky left-0 z-10 bg-stone-50 px-4 py-2">On site</td>
                  {r.days.map((d) => <td key={d.key} className={cn("text-center tabular-nums", d.sunday && "bg-stone-100")}>{d.total ? num(d.total) : ""}</td>)}
                  <td className="px-3 text-right tabular-nums">{num(t.workerDays)}</td><td className="px-3 text-right tabular-nums">{num(t.ot)}</td><td className="px-3 pr-5 text-right tabular-nums">{inr(t.wages)}</td>
                </tr></tfoot>
              </table></div>
            )}
          </Card>
        )}
      </>}
    </>
  );
}

const isSun = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).getUTCDay() === 0;

function Row({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return <div className="flex items-center justify-between gap-3 px-5 py-2.5"><dt className="text-muted">{label}</dt><dd className="text-right font-medium tabular-nums">{value}{sub && <span className="block text-xs font-normal text-muted">{sub}</span>}</dd></div>;
}
