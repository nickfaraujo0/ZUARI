import { prisma } from "@/lib/db";
import { taskScope } from "@/lib/access";
import { api } from "@/lib/mobile";

export const GET = api(async (u, req) => {
  const done = new URL(req.url).searchParams.get("show") === "done";
  const tasks = await prisma.task.findMany({
    where: { ...taskScope(u), status: { in: done ? ["COMPLETED", "VERIFIED"] : ["NOT_STARTED", "IN_PROGRESS"] } },
    select: { id: true, title: true, status: true, progress: true, dueDate: true, priority: true, project: { select: { name: true } } },
    orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }], take: 100,
  });
  return { tasks };
});
