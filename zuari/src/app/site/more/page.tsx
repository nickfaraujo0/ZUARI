import Link from "next/link";
import { Bell, Building2, ChevronRight, Boxes, ClipboardCheck, Clock, FileText, Images, ListChecks, Repeat, ScanLine, ShieldCheck, LayoutDashboard, LogOut, Package, UserRound, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { projectScope } from "@/lib/access";
import { SignOut } from "@/components/signout";
import { SiteHeader } from "@/components/site-ui";
import { Avatar, Progress } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/utils";
import { tFor } from "@/lib/i18n";
import { isSiteRole } from "@/lib/roles";
import { canSwitch } from "@/lib/switching";

export const metadata = { title: "More" };

export default async function More() {
  const u = await requireUser();
  const tr = tFor(u.locale);
  const [projects, unread] = await Promise.all([
    prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true, progress: true, location: true } }),
    prisma.notification.count({ where: { userId: u.id, readAt: null } }),
  ]);
  const row = "flex h-16 items-center gap-4 rounded-2xl border border-line bg-white px-4 text-base font-medium active:bg-stone-50";
  return (
    <>
      <SiteHeader title={tr("More")} />
      <div className="space-y-6 p-5">
        <div className="flex items-center gap-4"><Avatar name={u.name} size={64} /><div><p className="text-xl font-semibold">{u.name}</p><p className="text-sm text-muted">{ROLE_LABEL[u.role]} · {u.company.name}</p><p className="text-xs text-muted">{u.email}</p></div></div>
        <div className="space-y-3">
          {canSwitch(u) && <Link href="/site/switch" className={row}><Repeat className="size-5 text-river" />{u.roles.includes("DIRECTOR") || u.viewer ? "Switch role / view as" : "Switch role"}<ChevronRight className="ml-auto size-5 text-muted" /></Link>}
          <Link href="/site/notifications" className={row}><Bell className="size-5 text-river" />{tr("Notifications")}{unread > 0 && <span className="rounded-full bg-laterite px-2 py-0.5 text-xs text-white">{unread}</span>}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
          {!isSiteRole(u.role) && <>
            <Link href="/site/projects" className={row}><Building2 className="size-5 text-river" />{tr("Projects")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
            <Link href="/site/tasks" className={row}><ListChecks className="size-5 text-river" />{tr("Tasks")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
            <Link href="/site/progress" className={row}><Images className="size-5 text-river" />{tr("Progress photos")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
            <Link href="/site/checkins" className={row}><ScanLine className="size-5 text-river" />{tr("Attendance check-ins")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
          </>}
          <Link href="/site/profile" className={row}><UserRound className="size-5 text-river" />{tr("Profile & password")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
          {u.role !== "CONTRACTOR" && <Link href="/site/attendance" className={row}><Users className="size-5 text-river" />{tr(isSiteRole(u.role) ? "Attendance" : "Scan attendance")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>}
          {u.role !== "CONTRACTOR" && <Link href="/site/materials" className={row}><Package className="size-5 text-river" />{tr("Materials")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>}
          {u.role !== "CONTRACTOR" && <Link href="/site/inspections" className={row}><ClipboardCheck className="size-5 text-river" />{tr("Inspections")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>}
          <Link href="/site/safety" className={row}><ShieldCheck className="size-5 text-river" />{tr("Safety")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
          <Link href="/site/delay" className={row}><Clock className="size-5 text-river" />{tr("Log a delay")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
          {u.role !== "CONTRACTOR" && <Link href="/site/inventory" className={row}><Boxes className="size-5 text-river" />{tr("Tools & equipment")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>}
          <Link href="/site/drawings" className={row}><FileText className="size-5 text-river" />{tr("Drawings & documents")}<ChevronRight className="ml-auto size-5 text-muted" /></Link>
          {!isSiteRole(u.role) && <a href="/api/view?to=desktop" className={row}><LayoutDashboard className="size-5 text-river" />{tr("Open full dashboard")}<ChevronRight className="ml-auto size-5 text-muted" /></a>}
        </div>
        <div><h2 className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-muted">{tr("My projects")}</h2>
          <div className="space-y-3">{projects.map((p) => <div key={p.id} className="rounded-2xl border border-line bg-white p-4"><p className="font-semibold">{p.name}</p><p className="mb-3 text-sm text-muted">{p.location}</p><div className="flex items-center gap-3"><Progress value={p.progress} className="flex-1" /><span className="text-sm tabular-nums">{p.progress}%</span></div></div>)}{!projects.length && <p className="text-sm text-muted">No projects yet.</p>}</div>
        </div>
        <SignOut className={`${row} w-full text-red-700`}><LogOut className="size-5" />{tr("Sign out")}</SignOut>
      </div>
    </>
  );
}
