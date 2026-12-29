import { cn, fmtShort, num } from "@/lib/utils";

export type ChartDay = { date: Date; key: string; sunday: boolean; total: number; absent: number; sites: Map<string, number> };

/** One series (worker-days), so no legend. Each day is a focusable column with a tooltip; the register and site table are the table view. */
export function HeadcountChart({ days, peak, step, sites, compact }: { days: ChartDay[]; peak: number; step: number; sites: { id: string; name: string }[]; compact?: boolean }) {
  const top = Math.max(5, Math.ceil(peak / 5) * 5);
  return (
    <div className={cn("border-t border-line/70 pb-4 pt-5", compact ? "px-3" : "px-5")}>
      <div className="flex gap-2">
        <div className="flex h-44 w-7 flex-col justify-between text-right text-[10px] tabular-nums text-muted"><span>{top}</span><span>{top / 2}</span><span>0</span></div>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44">{[0, 50, 100].map((y) => <div key={y} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${y}%` }} />)}</div>
          <div className="relative flex h-44 items-end gap-[2px]">
            {days.map((d) => (
              <div key={d.key} tabIndex={0} aria-label={`${fmtShort(d.date)}: ${num(d.total)} on site, ${d.absent} absent`} className={cn("group relative flex h-full flex-1 items-end justify-center outline-none", d.sunday && "bg-stone-100/70")}>
                {d.total > 0 && <div className="w-full max-w-6 rounded-t-[4px] bg-river transition group-hover:bg-river-soft group-focus:bg-river-soft" style={{ height: `${(d.total / top) * 100}%` }} />}
                <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 hidden w-max min-w-36 -translate-x-1/2 rounded-lg bg-charcoal px-3 py-2 text-[11px] text-ivory shadow-lg group-hover:block group-focus:block">
                  <p className="font-semibold">{d.date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</p>
                  {d.sunday && !d.total ? <p className="text-ivory/70">Sunday, site closed</p> : <>
                    <p>{num(d.total)} on site{d.absent ? ` · ${d.absent} absent` : ""}</p>
                    {sites.filter((s) => d.sites.get(s.id)).map((s) => <p key={s.id} className="text-ivory/70">{s.name}: {num(d.sites.get(s.id)!)}</p>)}
                  </>}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-[2px] text-[10px] text-muted">{days.map((d, i) => <span key={d.key} className="flex-1 text-center">{i % step === 0 ? fmtShort(d.date).replace(/ \w+$/, (m) => (step > 1 ? m : "")) : ""}</span>)}</div>
        </div>
      </div>
    </div>
  );
}
