import { prisma } from "@/lib/db";
import { projectScope, taskScope } from "@/lib/access";
import { api } from "@/lib/mobile";

const taskSelect = { id: true, title: true, status: true, progress: true, dueDate: true, priority: true, project: { select: { name: true } } } as const;

export const GET = api(async (u) => {
  const [projects, tasks, unread] = await Promise.all([
    prisma.project.findMany({ where: projectScope(u), select: { id: true, name: true, location: true, progress: true }, orderBy: { createdAt: "asc" } }),
    prisma.task.findMany({ where: taskScope(u), select: taskSelect, orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }], take: 100 }),
    prisma.notification.count({ where: { userId: u.id, readAt: null } }),
  ]);
  const open = tasks.filter((t) => t.status === "NOT_STARTED" || t.status === "IN_PROGRESS");
  return { projects, tasks: open.slice(0, 5), counts: { total: tasks.length, completed: tasks.length - open.length, remaining: open.length }, unread };
});
