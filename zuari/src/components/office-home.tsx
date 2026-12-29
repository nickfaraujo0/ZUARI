import Link from "next/link";
import { AlertTriangle, CalendarCheck, ChevronRight, ClipboardCheck, Clock, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { portfolio } from "@/lib/queries";
import { todayOnSite, waitingOnYou } from "@/lib/dashboard";
import { placeOf } from "@/lib/attendance-card";
import { attendanceReport, resolveRange } from "@/lib/attendance-report";
import { HomeBar } from "./site-ui";
import { Chip, Photo, Progress } from "./ui";
import { cn, greeting, HEALTH, HEALTH_TONE, inr, startOfToday } from "@/lib/utils";
import { tFor } from "@/lib/i18n";

/** Phone home for directors and project managers: what needs them today, then each project at a glance. */
export async function OfficeHome({ u, unread }: { u: SessionUser; unread: number }) {
  const tr = tFor(u.locale);
  const projects = await portfolio(u);
  const live = projects.filter((p) => p.status === "ACTIVE" || p.status === "PLANNING");
  const ids = live.map((p) => p.id);
  const [waiting, today, checkins, week] = await Promise.all([
    waitingOnYou(u, projects.map((p) => p.id)),
    todayOnSite(u, live.map((p) => ({ id: p.id, name: p.name }))),
    prisma.attendance.findMany({ where: { companyId: u.companyId, projectId: { in: ids }, date: startOfToday(), method: "CARD" }, select: { lat: true, distanceM: true, gpsAccuracyM: true, cardInPhoto: true } }),
    attendanceReport(u.companyId, live.map((p) => ({ id: p.id, name: p.name })), resolveRange({ period: "7d" })),
  ]);
  const onSite = today.reduce((s, t) => s + t.present + t.half, 0);
  const toCheck = checkins.filter((c) => placeOf(c) === "off_site" || placeOf(c) === "no_gps" || c.cardInPhoto === false).length;
  const severe = live.reduce((s, p) => s + p.severeIssues, 0), open = live.reduce((s, p) => s + p.openIssues, 0);
  const overdue = live.reduce((s, p) => s + p.overdue, 0);
  const noUpdate = today.filter((t) => !t.updated && t.photos === 0).length;

  const tile = (href: string | null, icon: React.ReactNode, value: number | string, label: string, sub: string, alert = false) => {
    const body = (
      <>
        <span className={cn("flex size-9 items-center justify-center rounded-xl", alert ? "bg-red-50 text-red-700" : "bg-river/10 text-river")}>{icon}</span>
        <p className="mt-3 text-3xl font-semibold tabular-nums leading-none">{value}</p>
        <p className="mt-1.5 text-sm font-medium">{label}</p>
        <p className={cn("text-xs", alert ? "text-red-700" : "text-muted")}>{sub}</p>
      </>
    );
    return href ? <Link href={href} className="rounded-2xl border border-line bg-white p-4 shadow-card active:scale-[.99]">{body}</Link> : <div className="rounded-2xl border border-line bg-white p-4 shadow-card">{body}</div>;
  };

  return (
    <>
      <HomeBar name={u.name} unread={unread} label="ZUARI" />
      <div className="px-5 pt-5">
        <h1 className="font-serif text-4xl font-semibold leading-tight text-river-deep">{tr(greeting())}, {u.name.split(" ")[0]}</h1>
        <p className="mt-1 text-sm text-muted">{u.title ?? "Office"} · {u.company.name}</p>
      </div>

      <section className="mt-5 px-5">
        <Link href="/site/approvals" className={cn("flex items-center gap-4 rounded-2xl p-4 shadow-card active:scale-[.99]", waiting.length ? "bg-river text-ivory" : "border border-line bg-white")}>
          <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl text-xl font-semibold tabular-nums", waiting.length ? "bg-ivory text-river" : "bg-emerald-50 text-emerald-700")}>{waiting.length}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold">{waiting.length ? tr("Waiting for your decision") : tr("Nothing waiting on you")}</span>
            <span className={cn("block truncate text-sm", waiting.length ? "text-ivory/75" : "text-muted")}>{waiting.length ? waiting.slice(0, 2).map((w) => `${tr(w.label)}${w.amount != null ? ` ${inr(w.amount)}` : ""}`).join(" · ") : tr("Approvals will appear here")}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 opacity-70" />
        </Link>
      </section>

      <section className="mt-6 px-5">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-muted">{tr("Today on site")}</h2>
        <div className="grid grid-cols-2 gap-3">
          {tile("/site/attendance-report", <Users className="size-5" />, onSite, tr("Workers on site"), checkins.length ? `${checkins.length} ${tr("by ID card")}` : tr("No card check-ins yet"))}
          {tile("/site/checkins", <ClipboardCheck className="size-5" />, toCheck, tr("Check-ins to review"), toCheck ? tr("Off site or card unreadable") : tr("All look fine"), toCheck > 0)}
          {tile(null, <AlertTriangle className="size-5" />, open, tr("Open issues"), severe ? `${severe} ${tr("high or critical")}` : tr("None serious"), severe > 0)}
          {tile("/site/tasks", <Clock className="size-5" />, overdue, tr("Overdue tasks"), noUpdate ? `${noUpdate} ${noUpdate === 1 ? tr("site has") : tr("sites have")} ${tr("sent nothing today")}` : tr("Every site has reported today"), overdue > 0)}
        </div>
      </section>

      <section className="mt-3 px-5">
        <Link href="/site/attendance-report" className="block rounded-2xl border border-line bg-white p-4 shadow-card active:scale-[.99]">
          <span className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-xl bg-river/10 text-river"><CalendarCheck className="size-5" /></span><span className="flex-1"><span className="block text-sm font-semibold">{tr("Attendance, last 7 days")}</span><span className="block text-xs text-muted">{Math.round(week.avgPerDay * 10) / 10} {tr("on site per day")} · {Math.round(week.rate)}% {tr("attendance")} · {week.total.absent} {tr("absent")}{week.total.noOut ? <span className="text-amber-700"> · {week.total.noOut} {tr("without check-out")}</span> : null}</span></span><ChevronRight className="size-5 text-muted" /></span>
          <span className="mt-3 flex h-12 items-end gap-1" aria-hidden>{week.days.map((d) => <span key={d.key} className="flex-1 rounded-t-[3px] bg-river" style={{ height: `${week.peak ? Math.max(4, (d.total / week.peak) * 100) : 4}%`, opacity: d.total ? 1 : 0.15 }} />)}</span>
          <span className="mt-1 flex gap-1 text-[10px] text-muted" aria-hidden>{week.days.map((d) => <span key={d.key} className="flex-1 text-center">{d.date.toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "Asia/Kolkata" })}</span>)}</span>
        </Link>
      </section>

      <section className="mt-6 space-y-3 px-5">
        <div className="flex items-baseline justify-between"><h2 className="text-xs font-medium uppercase tracking-[0.18em] text-muted">{tr("Projects")}</h2><Link href="/site/projects" className="text-sm font-medium text-river">{tr("All")} ({projects.length})</Link></div>
        {!live.length && <p className="rounded-2xl border border-dashed border-line bg-white p-5 text-sm text-muted">{tr("No active projects.")}</p>}
        {live.slice(0, 4).map((p) => {
          const t = today.find((x) => x.id === p.id);
          return (
            <Link key={p.id} href={`/site/projects/${p.id}`} className="flex gap-4 rounded-2xl border border-line bg-white p-3 shadow-card active:scale-[.99]">
              {p.cover ? <Photo id={p.cover} className="size-20 shrink-0 rounded-xl" /> : <span className="size-20 shrink-0 rounded-xl bg-river/10" />}
              <span className="min-w-0 flex-1 py-0.5">
                <span className="flex items-start justify-between gap-2"><span className="truncate text-base font-semibold">{p.name}</span><Chip tone={HEALTH_TONE[p.health]}>{tr(HEALTH[p.health])}</Chip></span>
                <span className="mt-2 flex items-center gap-2"><Progress value={p.progress} className="flex-1" /><span className="text-xs tabular-nums text-muted">{p.progress}%</span></span>
                <span className="mt-1.5 block truncate text-xs text-muted">{t ? `${t.present + t.half} ${tr("on site")} · ` : ""}{p.overdue ? `${p.overdue} ${tr("overdue")} · ` : ""}{p.openIssues} {tr("open issues")}</span>
              </span>
            </Link>
          );
        })}
      </section>
    </>
  );
}
