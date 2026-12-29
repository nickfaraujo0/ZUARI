import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap, hasFinanceAccess, projectScope } from "@/lib/access";
import { attendanceReport, avgTime, ON_TIME, PERIODS, resolveRange } from "@/lib/attendance-report";
import { SITE_RADIUS_M } from "@/lib/attendance-card";
import { HeadcountChart } from "@/components/attendance-chart";
import { SiteHeader } from "@/components/site-ui";
import { cn, fmtDate, fmtShort, inr, num, pct, toInputDate } from "@/lib/utils";

export const metadata = { title: "Attendance" };

const wd = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "Asia/Kolkata" });
const dd = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" });

/** Attendance reports on the phone, for Directors (and anyone who may see the desktop report). The register shows the last 7 days of the period. */
export default async function PhoneAttendanceReport({ searchParams }: { searchParams: Promise<{ site?: string; period?: string }> }) {
  const u = await requireUser();
  if (!hasCap(u, "manage_operations") && !hasFinanceAccess(u)) notFound();
  const sp = await searchParams;
  const projects = await prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true }, orderBy: { name: "asc" } });
  const site = projects.find((p) => p.id === sp.site);
  const range = resolveRange({ period: sp.period ?? "7d" });
  const r = await attendanceReport(u.companyId, projects, range, site?.id);
  const t = r.total;
  const q = (o: { site?: string | null; period?: string }) => { const p = new URLSearchParams(); const s = o.site === undefined ? site?.id : o.site; const per = o.period ?? range.period; if (s) p.set("site", s); if (per !== "7d") p.set("period", per); const x = p.toString(); return `/site/attendance-report${x ? `?${x}` : ""}`; };
  const chip = (on: boolean) => cn("shrink-0 rounded-full px-4 py-2 text-sm font-medium ring-1 ring-inset", on ? "bg-river text-ivory ring-river" : "bg-white ring-line");
  const last7 = range.days.slice(-7);
  const step = range.days.length > 16 ? 7 : 1;

  return (
    <>
      <SiteHeader title="Attendance" />
      <div className="space-y-4 p-5">
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 scroll-hide">{Object.entries(PERIODS).map(([k, l]) => <Link key={k} href={q({ period: k })} className={chip(range.period === k)}>{l}</Link>)}</div>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 scroll-hide">
          <Link href={q({ site: null })} className={chip(!site)}>All sites</Link>
          {projects.map((p) => <Link key={p.id} href={q({ site: p.id })} className={chip(p.id === site?.id)}>{p.name}</Link>)}
        </div>
        <p className="text-xs text-muted">{site?.name ?? "All sites"} · {fmtDate(range.from)} – {fmtDate(range.to)}</p>

        {!t.marked ? <p className="rounded-2xl border border-dashed border-line bg-white p-5 text-sm text-muted">No attendance in this period.</p> : <>
          <div className="grid grid-cols-2 gap-3">
            <Tile label="On site per day" value={num(Math.round(r.avgPerDay * 10) / 10)} sub={`peak ${num(r.peak)} · ${r.workers} workers`} />
            <Tile label="Attendance rate" value={pct(r.rate)} sub={`${t.absent} absent · ${t.half} half days`} alert={r.rate < 80} />
            <Tile label="Worker-days" value={num(t.workerDays)} sub={`${num(t.ot)} h overtime`} />
            <Tile label="Wages" value={inr(t.wages)} sub="overtime not included" />
          </div>

          <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
            <h2 className="px-4 pt-4 text-sm font-semibold">On site each day</h2>
            <p className="px-4 text-xs text-muted">Tap a day for the breakdown</p>
            <HeadcountChart compact days={r.days} peak={r.peak} step={step} sites={site ? [] : r.sites.map((s) => ({ id: s.id, name: s.name }))} />
          </section>

          {!site && (
            <section className="space-y-3">
              <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-muted">By site · tap for the register</h2>
              {r.sites.map((s) => { const rate = s.marked ? (s.workerDays / s.marked) * 100 : 0; const days = r.days.filter((d) => (d.sites.get(s.id) ?? 0) > 0).length; return (
                <Link key={s.id} href={q({ site: s.id })} className="block rounded-2xl border border-line bg-white p-4 shadow-card active:scale-[.99]">
                  <div className="flex items-baseline justify-between gap-2"><p className="truncate font-semibold">{s.name}</p><p className={cn("text-sm font-semibold tabular-nums", s.marked && rate < 80 && "text-amber-700")}>{s.marked ? pct(rate) : "–"}</p></div>
                  <p className="mt-1 text-xs text-muted">{days ? num(Math.round((s.workerDays / days) * 10) / 10) : 0} on site per day · {s.workers.size} workers · {s.absent} absent · {inr(s.wages)}</p>
                  <p className="mt-0.5 text-xs text-muted">{s.last ? `Last marked ${fmtShort(s.last)}` : "Nothing marked"}{s.outside ? ` · ${s.outside} check-ins outside the site area` : ""}</p>
                </Link>); })}
            </section>
          )}

          {site && (
            <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
              <h2 className="px-4 pt-4 text-sm font-semibold">Register, last 7 days</h2>
              <p className="px-4 pb-3 text-xs text-muted">P present · ½ half day · A absent · + overtime</p>
              <div className="overflow-x-auto border-t border-line"><table className="w-full text-xs">
                <thead><tr className="bg-stone-50 text-muted"><th className="sticky left-0 bg-stone-50 px-3 py-1.5 text-left font-medium">Worker</th>{last7.map((d) => <th key={toInputDate(d)} className="w-7 text-center font-medium"><span className="block text-[10px] font-normal">{wd(d)}</span>{dd(d)}</th>)}<th className="px-3 text-right font-medium">Days</th></tr></thead>
                <tbody>{r.register.map((w) => { const shown = last7.reduce((s, d) => { const a = w.cells.get(toInputDate(d)); return s + (a?.status === "PRESENT" ? 1 : a?.status === "HALF" ? 0.5 : 0); }, 0); return (
                  <tr key={w.id} className="border-t border-line/70">
                    <td className="sticky left-0 max-w-32 bg-white px-3 py-1.5"><p className="truncate font-medium">{w.name}</p><p className="truncate text-muted">{w.trade}</p></td>
                    {last7.map((d) => { const a = w.cells.get(toInputDate(d)); const c = a?.status === "PRESENT" ? "P" : a?.status === "HALF" ? "½" : a?.status === "ABSENT" ? "A" : ""; return <td key={toInputDate(d)} className={cn("h-9 text-center font-semibold", c === "P" && "text-river", c === "½" && "bg-sand-soft text-laterite", c === "A" && "bg-red-50 text-red-700", !c && "text-muted/40")}>{c || "·"}{a && a.overtimeHours > 0 && <sup className="font-normal text-muted">+</sup>}</td>; })}
                    <td className="px-3 text-right font-medium tabular-nums">{num(shown)}</td>
                  </tr>); })}</tbody>
              </table></div>
            </section>
          )}

          <section className="rounded-2xl border border-line bg-white p-4 shadow-card">
            <h2 className="text-sm font-semibold">ID card check-ins</h2>
            {t.card ? <dl className="mt-2 divide-y divide-line/70 text-sm">
              <Line label="Average check-in" value={avgTime(t.firstIn) ?? "–"} />
              <Line label="Average check-out" value={avgTime(t.lastOut) ?? "–"} />
              <Line label="No evening check-out" value={t.noOut ? `${t.noOut} · half day` : "None"} alert={t.noOut > 0} />
              <Line label={`On time (by ${ON_TIME.h}:${String(ON_TIME.m).padStart(2, "0")} am)`} value={t.onTime + t.late ? `${pct((t.onTime / (t.onTime + t.late)) * 100)} · ${t.late} late` : "–"} />
              <Line label={`Outside ${SITE_RADIUS_M} m`} value={t.outside ? `${t.outside} to check` : "None"} alert={t.outside > 0} />
            </dl> : <p className="mt-1 text-sm text-muted">No card check-ins in this period.</p>}
            <Link href="/site/checkins" className="mt-3 block text-sm font-medium text-river">Today&apos;s check-ins with photos →</Link>
          </section>

          <section className="rounded-2xl border border-line bg-white p-4 shadow-card">
            <h2 className="text-sm font-semibold">By trade</h2>
            <dl className="mt-2 divide-y divide-line/70 text-sm">{r.trades.map((x) => <Line key={x.trade} label={`${x.trade} (${x.workers})`} value={`${num(x.workerDays)} days · ${inr(x.wages)}`} />)}</dl>
          </section>
        </>}
      </div>
    </>
  );
}

function Tile({ label, value, sub, alert }: { label: string; value: string; sub: string; alert?: boolean }) {
  return <div className="rounded-2xl border border-line bg-white p-4 shadow-card"><p className="text-xs text-muted">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p><p className={cn("mt-0.5 text-xs", alert ? "text-amber-700" : "text-muted")}>{sub}</p></div>;
}
function Line({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return <div className="flex items-center justify-between gap-3 py-2"><dt className="text-muted">{label}</dt><dd className={cn("text-right font-medium tabular-nums", alert && "text-amber-700")}>{value}</dd></div>;
}
