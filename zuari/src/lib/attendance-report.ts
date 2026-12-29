import type { AttendanceMethod, AttendanceStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { checkoutState, SITE_RADIUS_M } from "@/lib/attendance-card";
import { addDays, dayKey, parseDate, startOfToday, toInputDate } from "@/lib/utils";

/** Longest period one report covers; the day-by-day register is shown up to MUSTER_MAX_DAYS. */
export const MAX_DAYS = 92;
export const MUSTER_MAX_DAYS = 31;
/** A card check-in at or before this time (IST) counts as on time. */
export const ON_TIME = { h: 9, m: 0 };

export const PERIODS = { "7d": "Last 7 days", "30d": "Last 30 days", month: "This month", "last-month": "Last month" } as const;
export type Period = keyof typeof PERIODS;

const IST = 5.5 * 3600e3;
const weight = (s: AttendanceStatus) => (s === "PRESENT" ? 1 : s === "HALF" ? 0.5 : 0);
const minutesIST = (d: Date) => { const x = new Date(d.getTime() + IST); return x.getUTCHours() * 60 + x.getUTCMinutes(); };
const isSunday = (d: Date) => new Date(d.getTime() + IST).getUTCDay() === 0;

/** Resolves the period from the query string. Custom from/to wins over a preset; the range is clamped to today and MAX_DAYS. */
export function resolveRange(sp: { period?: string; from?: string; to?: string }) {
  const today = startOfToday();
  let from: Date, to = today, period: Period | "custom" = "30d";
  const f = parseDate(sp.from), t = parseDate(sp.to);
  if (f || t) {
    period = "custom";
    to = t && t <= today ? t : today;
    from = f && f <= to ? f : addDays(to, -29);
  } else {
    period = sp.period && sp.period in PERIODS ? (sp.period as Period) : "30d";
    const ym = toInputDate(today).slice(0, 7);
    if (period === "7d") from = addDays(today, -6);
    else if (period === "month") from = parseDate(`${ym}-01`)!;
    else if (period === "last-month") {
      const first = parseDate(`${ym}-01`)!;
      to = addDays(first, -1);
      from = parseDate(`${toInputDate(to).slice(0, 7)}-01`)!;
    } else from = addDays(today, -29);
  }
  if ((to.getTime() - from.getTime()) / 864e5 + 1 > MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1));
  const days: Date[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return { from, to, days, period };
}

type Row = {
  projectId: string; workerId: string; date: Date; status: AttendanceStatus; overtimeHours: number; method: AttendanceMethod;
  capturedAt: Date | null; distanceM: number | null; cardInPhoto: boolean | null; outAt: Date | null; fullStatus: AttendanceStatus | null;
  worker: { name: string; trade: string; dailyRate: unknown; contractor: { name: string } | null };
};

type Totals = { workerDays: number; marked: number; present: number; half: number; absent: number; ot: number; wages: number; card: number; onTime: number; late: number; outside: number; firstIn: number[]; out: number; noOut: number; lastOut: number[] };
const blank = (): Totals => ({ workerDays: 0, marked: 0, present: 0, half: 0, absent: 0, ot: 0, wages: 0, card: 0, onTime: 0, late: 0, outside: 0, firstIn: [], out: 0, noOut: 0, lastOut: [] });
function add(t: Totals, a: Row, now: Date, today: Date) {
  const w = weight(a.status);
  t.marked++; t.workerDays += w; t.ot += a.overtimeHours; t.wages += Number(a.worker.dailyRate) * w;
  if (a.status === "PRESENT") t.present++; else if (a.status === "HALF") t.half++; else t.absent++;
  if (a.method === "CARD") {
    t.card++;
    if (a.capturedAt) { const m = minutesIST(a.capturedAt); t.firstIn.push(m); if (m <= ON_TIME.h * 60 + ON_TIME.m) t.onTime++; else t.late++; }
    if (a.distanceM != null && a.distanceM > SITE_RADIUS_M) t.outside++;
    if (a.outAt) { t.out++; t.lastOut.push(minutesIST(a.outAt)); }
    else if (checkoutState(a, now, today) === "overdue") t.noOut++;
  }
}

export async function attendanceReport(companyId: string, projects: { id: string; name: string }[], range: { from: Date; to: Date; days: Date[] }, siteId?: string) {
  const ids = siteId ? [siteId] : projects.map((p) => p.id);
  const rows: Row[] = ids.length ? await prisma.attendance.findMany({
    where: { companyId, projectId: { in: ids }, date: { gte: range.from, lte: range.to } },
    select: { projectId: true, workerId: true, date: true, status: true, overtimeHours: true, method: true, capturedAt: true, distanceM: true, cardInPhoto: true, outAt: true, fullStatus: true, worker: { select: { name: true, trade: true, dailyRate: true, contractor: { select: { name: true } } } } },
  }) : [];

  const now = new Date(), today = startOfToday();
  const total = blank();
  const bySite = new Map<string, Totals & { workers: Set<string>; last: Date | null }>();
  const byDay = new Map<string, { total: number; sites: Map<string, number>; absent: number }>();
  const byTrade = new Map<string, { workers: Set<string>; workerDays: number; wages: number }>();
  const byWorker = new Map<string, { name: string; trade: string; contractor: string | null; rate: number; cells: Map<string, Row>; t: Totals }>();

  for (const a of rows) {
    add(total, a, now, today);
    const s = bySite.get(a.projectId) ?? { ...blank(), workers: new Set(), last: null };
    add(s, a, now, today); s.workers.add(a.workerId); if (!s.last || a.date > s.last) s.last = a.date; bySite.set(a.projectId, s);
    const k = dayKey(a.date), d = byDay.get(k) ?? { total: 0, sites: new Map(), absent: 0 };
    d.total += weight(a.status); d.sites.set(a.projectId, (d.sites.get(a.projectId) ?? 0) + weight(a.status)); if (a.status === "ABSENT") d.absent++; byDay.set(k, d);
    const tr = byTrade.get(a.worker.trade) ?? { workers: new Set(), workerDays: 0, wages: 0 };
    tr.workers.add(a.workerId); tr.workerDays += weight(a.status); tr.wages += Number(a.worker.dailyRate) * weight(a.status); byTrade.set(a.worker.trade, tr);
    const w = byWorker.get(a.workerId) ?? { name: a.worker.name, trade: a.worker.trade, contractor: a.worker.contractor?.name ?? null, rate: Number(a.worker.dailyRate), cells: new Map(), t: blank() };
    w.cells.set(k, a); add(w.t, a, now, today); byWorker.set(a.workerId, w);
  }

  const workingDays = range.days.filter((d) => !isSunday(d)).length;
  const daysWithAttendance = [...byDay.values()].filter((d) => d.total > 0).length;
  const name = new Map(projects.map((p) => [p.id, p.name]));
  return {
    total, workingDays, daysWithAttendance,
    workers: new Set(rows.map((r) => r.workerId)).size,
    avgPerDay: daysWithAttendance ? total.workerDays / daysWithAttendance : 0,
    rate: total.marked ? (total.workerDays / total.marked) * 100 : 0,
    peak: Math.max(0, ...[...byDay.values()].map((d) => d.total)),
    sites: ids.map((id) => ({ id, name: name.get(id) ?? "", ...(bySite.get(id) ?? { ...blank(), workers: new Set<string>(), last: null }) })),
    days: range.days.map((d) => ({ date: d, key: dayKey(d), sunday: isSunday(d), ...(byDay.get(dayKey(d)) ?? { total: 0, sites: new Map<string, number>(), absent: 0 }) })),
    trades: [...byTrade.entries()].map(([trade, v]) => ({ trade, workers: v.workers.size, workerDays: v.workerDays, wages: v.wages })).sort((a, b) => b.workerDays - a.workerDays),
    register: [...byWorker.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => a.trade.localeCompare(b.trade) || a.name.localeCompare(b.name)),
  };
}

export const avgTime = (mins: number[]) => {
  if (!mins.length) return null;
  const m = Math.round(mins.reduce((s, x) => s + x, 0) / mins.length), h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
