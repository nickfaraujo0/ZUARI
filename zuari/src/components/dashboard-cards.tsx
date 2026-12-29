import Link from "next/link";
import { CheckCircle2, ClipboardCheck, HardHat, Package, ShieldAlert, Timer } from "lucide-react";
import { Card, CardHead, Chip } from "./ui";
import type { Waiting } from "@/lib/dashboard";
import { cn, formatINR } from "@/lib/utils";

const SECTION: Record<string, { href: string; plural: string }> = {
  "Purchase order": { href: "/procurement", plural: "purchase orders" }, Expense: { href: "/expenses", plural: "expenses" }, "Contractor bill": { href: "/bills", plural: "contractor bills" },
  "Material request": { href: "/materials", plural: "material requests" }, "Ready to pay": { href: "/payments", plural: "ready to pay" },
};
const age = (d: Date) => Math.max(0, Math.floor((Date.now() - d.getTime()) / 864e5));

/** Approvals and payments that are stuck until this person acts, oldest first. */
export function WaitingCard({ items, verb }: { items: Waiting[]; verb: string }) {
  const groups = Object.entries(items.reduce<Record<string, number>>((m, i) => ((m[i.label] = (m[i.label] ?? 0) + 1), m), {}));
  return (
    <Card>
      <CardHead title="Waiting on you" sub={items.length ? `${items.length} item${items.length === 1 ? "" : "s"} to ${verb}, longest-waiting first` : undefined} />
      {!items.length ? (
        <p className="flex items-center gap-2 border-t border-line/70 px-5 py-5 text-sm text-muted"><CheckCircle2 className="size-4 text-emerald-600" />Nothing is waiting for you.</p>
      ) : (
        <>
          <ul className="divide-y divide-line/70 border-t border-line/70">
            {items.slice(0, 6).map((i) => {
              const d = age(i.since);
              return (
                <li key={i.key}><Link href={i.href} className="flex items-center gap-3 px-5 py-3 hover:bg-stone-50">
                  <Chip tone="grey" className="w-28 shrink-0 justify-center">{i.label}</Chip>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{i.title}</span><span className="block truncate text-xs text-muted">{i.sub}</span></span>
                  {i.amount != null && <span className="text-sm font-medium tabular-nums">{formatINR(i.amount)}</span>}
                  <span className={cn("w-16 text-right text-xs", d >= 3 ? "font-medium text-amber-700" : "text-muted")}>{d === 0 ? "today" : `${d} day${d === 1 ? "" : "s"}`}</span>
                </Link></li>
              );
            })}
          </ul>
          <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line/70 px-5 py-3 text-xs">
            <span className="text-muted">Open:</span>{groups.map(([l, n]) => <Link key={l} href={SECTION[l].href} className="font-medium text-river hover:underline">{SECTION[l].plural} ({n})</Link>)}
          </p>
        </>
      )}
    </Card>
  );
}

type B = { id: string; name: string; budget: number; spent: number; committed: number; used: number };
/** Spend and open commitments against each project's budget. */
export function BudgetCard({ rows }: { rows: B[] }) {
  if (!rows.length) return null;
  return (
    <Card>
      <CardHead title="Budget vs spend" sub="Spent (approved and paid) plus open purchase orders" action={<Link href="/budget" className="text-xs font-medium text-river hover:underline">Budget →</Link>} />
      <ul className="divide-y divide-line/70 border-t border-line/70">
        {rows.map((r) => {
          const spent = Math.min(100, (r.spent / r.budget) * 100), committed = Math.min(100 - spent, (r.committed / r.budget) * 100), over = r.used > 1, near = r.used >= 0.9 && !over;
          return (
            <li key={r.id}><Link href={`/projects/${r.id}`} className="block px-5 py-3 hover:bg-stone-50">
              <div className="flex items-center gap-3"><span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>{over && <Chip tone="red">Over budget</Chip>}{near && <Chip tone="amber">Near limit</Chip>}<span className="text-xs tabular-nums text-muted">{formatINR(r.spent + r.committed)} of {formatINR(r.budget)}</span></div>
              <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={`${Math.round(r.used * 100)}% of budget spent or committed`}>
                <span className={cn("h-full", over ? "bg-red-600" : "bg-river")} style={{ width: `${spent}%` }} /><span className={cn("h-full", over ? "bg-red-300" : "bg-amber-400")} style={{ width: `${committed}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-muted"><span className="mr-3">Spent {formatINR(r.spent)}</span><span>Committed {formatINR(r.committed)}</span></p>
            </Link></li>
          );
        })}
      </ul>
    </Card>
  );
}

type H = { failedInspections: number; snags: number; openSafety: number; daysSinceIncident: number | null; delayDays: number; lowStock: number };
/** Quality, safety, stock and delay signals in one glance. */
export function SiteHealthCard({ h }: { h: H }) {
  const rows = [
    { icon: ClipboardCheck, label: "Failed inspections", value: h.failedInspections, note: "awaiting re-inspection", href: "/inspections", bad: h.failedInspections > 0 },
    { icon: ClipboardCheck, label: "Open snags", value: h.snags, note: "from inspections", href: "/issues", bad: h.snags > 0 },
    { icon: ShieldAlert, label: "Safety", value: h.daysSinceIncident == null ? "—" : `${h.daysSinceIncident} d`, note: `${h.daysSinceIncident == null ? "no incident recorded" : "without an incident"}${h.openSafety ? ` · ${h.openSafety} open` : ""}`, href: "/safety", bad: h.openSafety > 0 },
    { icon: Package, label: "Low stock", value: h.lowStock, note: "materials at or below reorder level", href: "/materials", bad: h.lowStock > 0 },
    { icon: Timer, label: "Days lost to delays", value: h.delayDays, note: "in the last 30 days", href: "/projects", bad: h.delayDays >= 3 },
  ];
  return (
    <Card>
      <CardHead title="Site health" sub="Quality, safety, stock and delays" />
      <ul className="divide-y divide-line/70 border-t border-line/70">
        {rows.map((r) => (
          <li key={r.label}><Link href={r.href} className="flex items-center gap-3 px-5 py-3 hover:bg-stone-50">
            <r.icon className={cn("size-4 shrink-0", r.bad ? "text-amber-600" : "text-muted")} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{r.label}</span><span className="block truncate text-xs text-muted">{r.note}</span></span>
            <span className={cn("text-lg font-semibold tabular-nums", r.bad && "text-amber-700")}>{r.value}</span>
          </Link></li>
        ))}
      </ul>
    </Card>
  );
}

type T = { id: string; name: string; present: number; half: number; absent: number; photos: number; updated: boolean };
/** Is each active site reporting today? Attendance, photos and a site update. */
export function TodayCard({ rows }: { rows: T[] }) {
  if (!rows.length) return null;
  return (
    <Card>
      <CardHead title="Today on site" sub="Attendance, photos and updates so far" action={<Link href="/attendance" className="text-xs font-medium text-river hover:underline">Attendance report</Link>} />
      <ul className="divide-y divide-line/70 border-t border-line/70">
        {rows.map((r) => {
          const marked = r.present + r.half + r.absent > 0;
          return (
            <li key={r.id}><Link href={`/projects/${r.id}/site`} className="block px-5 py-3 hover:bg-stone-50">
              <p className="flex items-center gap-2 text-sm font-medium"><HardHat className="size-4 shrink-0 text-muted" /><span className="truncate">{r.name}</span></p>
              <p className="mt-1.5 flex flex-wrap gap-1.5">
                {marked ? <Chip tone="green">{r.present} present{r.half ? ` · ${r.half} half` : ""}{r.absent ? ` · ${r.absent} absent` : ""}</Chip> : <Chip tone="amber">Attendance not taken</Chip>}
                <Chip tone={r.photos ? "green" : "grey"}>{r.photos} photo{r.photos === 1 ? "" : "s"}</Chip>
                <Chip tone={r.updated ? "green" : "grey"}>{r.updated ? "Update sent" : "No update yet"}</Chip>
              </p>
            </Link></li>
          );
        })}
      </ul>
    </Card>
  );
}
