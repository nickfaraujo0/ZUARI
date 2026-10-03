"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { action, cuid, obj, optDate } from "@/lib/action";
import { assertManager, assertProject, UserError } from "@/lib/access";
import { logActivity } from "@/lib/services";
import { parseDate } from "@/lib/utils";

const refresh = () => revalidatePath("/", "layout");

async function nextNumber(companyId: string) {
  const n = await prisma.rfi.count({ where: { companyId } });
  return `RFI-${new Date().getFullYear()}-${String(n + 1).padStart(4, "0")}`;
}

export const createRfi = action(async (u, fd) => {
  assertManager(u);
  const d = z.object({
    projectId: cuid("Project"), subject: z.string().min(3, "Give the RFI a short subject").max(140), question: z.string().min(5, "Describe the question").max(4000),
    directedTo: z.string().min(2, "Who is this question for?").max(100), dueDate: optDate,
  }).parse(obj(fd));
  const project = await assertProject(u, d.projectId);
  let rfi;
  for (let attempt = 0; attempt < 3 && !rfi; attempt++) {
    try {
      rfi = await prisma.rfi.create({ data: { companyId: u.companyId, projectId: project.id, number: await nextNumber(u.companyId), subject: d.subject, question: d.question, directedTo: d.directedTo, dueDate: parseDate(d.dueDate), costImpact: fd.get("costImpact") === "on", scheduleImpact: fd.get("scheduleImpact") === "on", raisedById: u.id } });
    } catch (e) { if ((e as { code?: string }).code !== "P2002" || attempt === 2) throw e; }
  }
  if (!rfi) throw new UserError("Could not allocate an RFI number, try again.");
  await logActivity({ companyId: u.companyId, projectId: project.id, actorId: u.id, type: "RFI", message: `${u.name} raised ${rfi.number}`, detail: rfi.subject });
  refresh();
  redirect(`/rfis/${rfi.id}`);
});

async function load(u: { companyId: string }, id: string) {
  const rfi = await prisma.rfi.findFirst({ where: { id, companyId: u.companyId } });
  if (!rfi) throw new UserError("RFI not found.");
  return rfi;
}

export const answerRfi = action(async (u, fd) => {
  assertManager(u);
  const d = z.object({ id: cuid("RFI"), answer: z.string().min(2, "Record the answer").max(4000) }).parse(obj(fd));
  const rfi = await load(u, d.id);
  await assertProject(u, rfi.projectId);
  if (rfi.status === "CLOSED") throw new UserError("This RFI is closed. Reopen it to change the answer.");
  await prisma.rfi.update({ where: { id: rfi.id }, data: { answer: d.answer, answeredById: u.id, answeredAt: new Date(), status: "ANSWERED" } });
  await logActivity({ companyId: u.companyId, projectId: rfi.projectId, actorId: u.id, type: "RFI", message: `${u.name} recorded the answer to ${rfi.number}`, detail: rfi.subject });
  refresh();
  return { message: "Answer recorded" };
});

/** Close an answered RFI, or reopen a closed one (its answer is kept). */
export const setRfiClosed = action(async (u, fd) => {
  assertManager(u);
  const d = z.object({ id: cuid("RFI"), closed: z.enum(["yes", "no"]) }).parse(obj(fd));
  const rfi = await load(u, d.id);
  await assertProject(u, rfi.projectId);
  if (d.closed === "yes") {
    if (rfi.status !== "ANSWERED") throw new UserError("Record an answer before closing the RFI.");
    await prisma.rfi.update({ where: { id: rfi.id }, data: { status: "CLOSED", closedAt: new Date() } });
  } else {
    await prisma.rfi.update({ where: { id: rfi.id }, data: { status: rfi.answer ? "ANSWERED" : "OPEN", closedAt: null } });
  }
  refresh();
  return { message: d.closed === "yes" ? "RFI closed" : "RFI reopened" };
});
