import { prisma } from "@/lib/db";
import { hasFinanceAccess, projectScope } from "@/lib/access";
import { budgetRows } from "@/lib/dashboard";
import { api } from "@/lib/mobile";
import { MODULES } from "@/lib/mobile-modules";
import { inr, startOfToday } from "@/lib/utils";

/** The office home screen: counts that need attention, what is waiting on this person, and each project at a glance. */
export const GET = api(async (u) => {
  const projects = await prisma.project.findMany({ where: { ...projectScope(u), status: { not: "COMPLETED" } }, select: { id: true, name: true, location: true, progress: true, budget: true }, orderBy: { createdAt: "asc" } });
  const ids = projects.map((p) => p.id), today = startOfToday();
  const [waiting, overdue, issues, budget] = await Promise.all([
    MODULES.approvals.list(u, ""),
    prisma.task.count({ where: { projectId: { in: ids }, status: { in: ["NOT_STARTED", "IN_PROGRESS"] }, dueDate: { lt: today } } }),
    prisma.issue.count({ where: { projectId: { in: ids }, status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } } }),
    hasFinanceAccess(u) ? budgetRows(u, projects) : Promise.resolve([]),
  ]);
  return {
    stats: [{ label: "Waiting on you", value: String(waiting.length), tone: waiting.length ? "amber" : "grey" }, { label: "Overdue tasks", value: String(overdue), tone: overdue ? "red" : "grey" }, { label: "Open issues", value: String(issues), tone: issues ? "amber" : "grey" }, { label: "Active projects", value: String(projects.length), tone: "grey" }],
    waiting: waiting.slice(0, 6),
    projects: projects.map((p) => ({ id: p.id, name: p.name, location: p.location, progress: p.progress, used: budget.find((b) => b.id === p.id) ? `${Math.round(budget.find((b) => b.id === p.id)!.used * 100)}% of ${inr(Number(p.budget))} used` : null })),
  };
});
