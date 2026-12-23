import Link from "next/link";
import { ExternalLink, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { issueScope, photoScope, requireProject } from "@/lib/access";
import { portfolio } from "@/lib/queries";
import { budgetRows, todayOnSite } from "@/lib/dashboard";
import { SiteHeader } from "@/components/site-ui";
import { Chip, Photo, Progress } from "@/components/ui";
import { fmtShort, HEALTH, HEALTH_TONE, inr, relative } from "@/lib/utils";
import { tFor } from "@/lib/i18n";

export const metadata = { title: "Project" };
const SEV_TONE = { CRITICAL: "red", HIGH: "amber", MEDIUM: "grey", LOW: "grey" } as const;
const SEV_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as const;

/** A project on the phone: health, today's site activity, money, issues, phases and the latest photos. */
export default async function SiteProject({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const tr = tFor(u.locale);
  const project = await requireProject(u, (await params).id);
  const p = (await portfolio(u)).find((x) => x.id === project.id)!;
  const [today, money, issues, photos] = await Promise.all([
    todayOnSite(u, [{ id: p.id, name: p.name }]),
    budgetRows(u, [{ id: p.id, name: p.name, budget: p.budget }]),
    prisma.issue.findMany({ where: { ...issueScope(u), projectId: p.id, status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } }, select: { id: true, title: true, severity: true, createdAt: true }, take: 50 }),
    prisma.progressPhoto.findMany({ where: { ...photoScope(u), projectId: p.id }, orderBy: { takenAt: "desc" }, take: 9, select: { id: true, takenAt: true } }),
  ]);
  const t = today[0], m = money[0];
  const worst = issues.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 5);
  const h2 = "mb-3 text-xs font-medium uppercase tracking-[0.18em] text-muted";
  return (
    <>
      <SiteHeader title={p.name} back="/site/projects" />
      <div className="space-y-6 p-5">
        <section className="rounded-2xl border border-line bg-white p-4 shadow-card">
          <div className="flex items-start justify-between gap-3"><p className="text-sm text-muted">{p.location} · {p.client}</p><Chip tone={HEALTH_TONE[p.health]}>{tr(HEALTH[p.health])}</Chip></div>
          <div className="mt-4 flex items-end gap-3"><p className="text-4xl font-semibold tabular-nums leading-none">{p.progress}%</p><p className="pb-0.5 text-sm text-muted">{tr("complete")} · {tr("due")} {fmtShort(p.expectedEnd)}</p></div>
          <Progress value={p.progress} className="mt-3" />
          <p className="mt-3 text-xs text-muted">{p.manager ? `${tr("Manager")}: ${p.manager.name}` : tr("No manager assigned")}{p.overdue ? ` · ${p.overdue} ${tr("tasks overdue")}` : ""}</p>
        </section>

        {t && (
          <section><h2 className={h2}>{tr("Today on site")}</h2>
            <Link href={`/site/checkins?project=${p.id}`} className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-white text-center shadow-card active:scale-[.99]">
              <span className="p-3"><Users className="mx-auto size-4 text-river" /><span className="mt-1 block text-2xl font-semibold tabular-nums">{t.present + t.half}</span><span className="text-xs text-muted">{tr("workers")}</span></span>
              <span className="p-3"><span className="block pt-5 text-2xl font-semibold tabular-nums">{t.photos}</span><span className="text-xs text-muted">{tr("photos")}</span></span>
              <span className="p-3"><span className="block pt-5 text-base font-semibold">{t.updated ? tr("Sent") : tr("Not yet")}</span><span className="text-xs text-muted">{tr("site update")}</span></span>
            </Link>
          </section>
        )}

        {m && (
          <section><h2 className={h2}>{tr("Budget")}</h2>
            <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
              <div className="flex items-baseline justify-between"><p className="text-2xl font-semibold tabular-nums">{Math.round(m.used * 100)}%</p><p className="text-sm text-muted">{tr("of")} {inr(m.budget)} {tr("used")}</p></div>
              <Progress value={Math.round(m.used * 100)} tone={m.used > 1 ? "amber" : m.used > 0.9 ? "amber" : "river"} className="mt-3" />
              <p className="mt-3 text-xs text-muted">{tr("Spent")} {inr(m.spent)} · {tr("Committed")} {inr(m.committed)} · {tr("Left")} {inr(Math.max(0, m.budget - m.spent - m.committed))}</p>
            </div>
          </section>
        )}

        <section><h2 className={h2}>{tr("Open issues")} · {issues.length}</h2>
          {!worst.length ? <p className="rounded-2xl border border-dashed border-line bg-white p-4 text-center text-sm text-muted">{tr("No open issues.")}</p> : (
            <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-white shadow-card">
              {worst.map((i) => <li key={i.id} className="flex items-center gap-3 px-4 py-3"><Chip tone={SEV_TONE[i.severity]}>{tr(i.severity[0] + i.severity.slice(1).toLowerCase())}</Chip><span className="min-w-0 flex-1 truncate text-sm font-medium">{i.title}</span><span className="shrink-0 text-xs text-muted">{relative(i.createdAt)}</span></li>)}
            </ul>
          )}
        </section>

        {p.phases.length > 0 && (
          <section><h2 className={h2}>{tr("Phases")}</h2>
            <ul className="space-y-3 rounded-2xl border border-line bg-white p-4 shadow-card">
              {p.phases.map((ph) => <li key={ph.id}><div className="mb-1 flex justify-between text-sm"><span className="font-medium">{ph.name}</span><span className="tabular-nums text-muted">{ph.progress}%</span></div><Progress value={ph.progress} thin /></li>)}
            </ul>
          </section>
        )}

        <section><h2 className={h2}>{tr("Latest photos")}</h2>
          {!photos.length ? <p className="rounded-2xl border border-dashed border-line bg-white p-4 text-center text-sm text-muted">{tr("No photos yet.")}</p> : (
            <div className="grid grid-cols-3 gap-2">{photos.map((ph) => <a key={ph.id} href={`/api/photos/${ph.id}`} target="_blank" rel="noreferrer" className="relative block"><Photo id={ph.id} className="aspect-square w-full rounded-xl" /><span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 text-[10px] text-white">{relative(ph.takenAt)}</span></a>)}</div>
          )}
        </section>

        <Link href={`/projects/${p.id}`} className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-white text-sm font-medium text-river"><ExternalLink className="size-4" />{tr("Open in the Command Center")}</Link>
      </div>
    </>
  );
}
