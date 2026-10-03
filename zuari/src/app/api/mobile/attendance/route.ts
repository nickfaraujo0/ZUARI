import { prisma } from "@/lib/db";
import { projectScope } from "@/lib/access";
import { api } from "@/lib/mobile";
import { startOfToday, toInputDate } from "@/lib/utils";

/** Today's attendance sheet: the person's active projects, the workforce, and what is already marked. Saving goes through /capture/attendance. */
export const GET = api(async (u, req) => {
  const today = startOfToday();
  const projects = await prisma.project.findMany({ where: { ...projectScope(u), status: { not: "COMPLETED" } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const pid = projects.find((p) => p.id === new URL(req.url).searchParams.get("project"))?.id ?? projects[0]?.id;
  const [workers, existing] = await Promise.all([
    prisma.worker.findMany({ where: { companyId: u.companyId, active: true }, select: { id: true, name: true, trade: true, contractor: { select: { name: true } } }, orderBy: { name: "asc" } }),
    pid ? prisma.attendance.findMany({ where: { companyId: u.companyId, projectId: pid, date: today } }) : [],
  ]);
  return {
    projects, projectId: pid ?? null, date: toInputDate(today),
    workers: workers.map((w) => ({ id: w.id, name: w.name, trade: w.trade, contractor: w.contractor?.name ?? null })),
    existing: Object.fromEntries(existing.map((a) => [a.workerId, { status: a.status, ot: a.overtimeHours }])),
  };
});
