import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { portfolio } from "@/lib/queries";
import { SiteHeader } from "@/components/site-ui";
import { Chip, Photo, Progress } from "@/components/ui";
import { fmtShort, HEALTH, HEALTH_TONE } from "@/lib/utils";
import { tFor } from "@/lib/i18n";

export const metadata = { title: "Projects" };

const ORDER = { DELAYED: 0, AT_RISK: 1, ON_TRACK: 2, PAUSED: 3, DONE: 4 } as const;

/** Every project this person can see, most worrying first. */
export default async function SiteProjects() {
  const u = await requireUser();
  const tr = tFor(u.locale);
  const projects = (await portfolio(u)).sort((a, b) => ORDER[a.health] - ORDER[b.health] || a.name.localeCompare(b.name));
  return (
    <>
      <SiteHeader title={tr("Projects")} />
      <div className="space-y-3 p-5">
        {!projects.length && <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-center text-sm text-muted">{tr("No projects yet.")}</p>}
        {projects.map((p) => (
          <Link key={p.id} href={`/site/projects/${p.id}`} className="block overflow-hidden rounded-2xl border border-line bg-white shadow-card active:scale-[.99]">
            {p.cover && <Photo id={p.cover} className="h-32 w-full" />}
            <div className="p-4">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-lg font-semibold">{p.name}</p><p className="truncate text-sm text-muted">{p.location} · {p.client}</p></div><Chip tone={HEALTH_TONE[p.health]}>{tr(HEALTH[p.health])}</Chip></div>
              <div className="mt-3 flex items-center gap-2"><Progress value={p.progress} className="flex-1" /><span className="text-sm tabular-nums text-muted">{p.progress}%</span></div>
              <p className="mt-2 text-xs text-muted">{tr("Due")} {fmtShort(p.expectedEnd)}{p.nextMilestone ? ` · ${tr("Next")}: ${p.nextMilestone.name}` : ""}{p.overdue ? ` · ${p.overdue} ${tr("overdue")}` : ""}{p.severeIssues ? ` · ${p.severeIssues} ${tr("serious issues")}` : ""}</p>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
