"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { action, cuid, dateStr, files, obj, optId } from "@/lib/action";
import { assertManager, assertOperations, assertProject, UserError } from "@/lib/access";
import { logActivity } from "@/lib/services";
import { fmtTime, parseDate, startOfToday, toInputDate } from "@/lib/utils";
import { captureTimeProblem, distanceM, parseCard } from "@/lib/attendance-card";
import { readQr } from "@/lib/qr";
import { MAX_PHOTO, removeFiles, storeImage } from "@/lib/storage";

const refresh = () => revalidatePath("/", "layout");
const worker = z.object({ name: z.string().min(2, "Name is required").max(80), trade: z.string().min(2, "Trade is required").max(60), phone: z.string().max(30).optional(), dailyRate: z.coerce.number().min(0).max(100000), contractorId: optId });

async function checkContractor(companyId: string, id?: string) {
  if (id && !(await prisma.contractor.findFirst({ where: { id, companyId } }))) throw new UserError("Choose a contractor from your company.");
}
export const createWorker = action(async (u, fd) => {
  assertManager(u);
  const d = worker.parse(obj(fd));
  await checkContractor(u.companyId, d.contractorId);
  await prisma.worker.create({ data: { ...d, companyId: u.companyId } });
  refresh(); return { message: "Worker added" };
});
export const updateWorker = action(async (u, fd) => {
  assertManager(u);
  const d = worker.extend({ id: cuid("Worker"), active: z.enum(["true", "false"]) }).parse(obj(fd));
  await checkContractor(u.companyId, d.contractorId);
  const r = await prisma.worker.updateMany({ where: { id: d.id, companyId: u.companyId }, data: { name: d.name, trade: d.trade, phone: d.phone ?? null, dailyRate: d.dailyRate, contractorId: d.contractorId ?? null, active: d.active === "true" } });
  if (!r.count) throw new UserError("Worker not found.");
  refresh(); return { message: "Saved" };
});

/** Attendance sheet for one project and day. A worker can be on only one site per day. */
export const markAttendance = action(async (u, fd) => {
  assertOperations(u);
  const d = z.object({ projectId: cuid("Project"), date: dateStr("Date") }).parse(obj(fd));
  const project = await assertProject(u, d.projectId);
  const day = parseDate(d.date)!;
  if (day.getTime() > startOfToday().getTime()) throw new UserError("You can't mark attendance for a future date.");
  const rows = [...fd.entries()].filter(([k]) => k.startsWith("s_")).map(([k, v]) => ({ id: k.slice(2), status: String(v), ot: Math.max(0, Math.min(16, Number(fd.get(`o_${k.slice(2)}`)) || 0)) }));
  const workers = new Set((await prisma.worker.findMany({ where: { companyId: u.companyId, active: true, id: { in: rows.map((r) => r.id) } }, select: { id: true } })).map((w) => w.id));
  const elsewhere = await prisma.attendance.findMany({ where: { companyId: u.companyId, date: day, projectId: { not: project.id }, workerId: { in: [...workers] } }, select: { workerId: true } });
  const blocked = new Set(elsewhere.map((e) => e.workerId));
  let present = 0, half = 0, skipped = 0;
  const orphaned: string[] = [];
  await prisma.$transaction(async (tx) => {
    for (const r of rows) {
      if (!workers.has(r.id)) continue;
      if (blocked.has(r.id)) { skipped++; continue; }
      if (r.status === "") {
        const gone = await tx.attendance.findMany({ where: { workerId: r.id, date: day, projectId: project.id, photoKey: { not: null } }, select: { photoKey: true } });
        orphaned.push(...gone.map((g) => g.photoKey!));
        await tx.attendance.deleteMany({ where: { workerId: r.id, date: day, projectId: project.id } }); continue;
      }
      if (!["PRESENT", "HALF", "ABSENT"].includes(r.status)) continue;
      if (r.status === "PRESENT") present++; else if (r.status === "HALF") half++;
      await tx.attendance.upsert({ where: { workerId_date: { workerId: r.id, date: day } }, update: { status: r.status as "PRESENT", overtimeHours: r.ot, markedById: u.id, projectId: project.id }, create: { companyId: u.companyId, projectId: project.id, workerId: r.id, date: day, status: r.status as "PRESENT", overtimeHours: r.ot, markedById: u.id } });
    }
    await logActivity({ companyId: u.companyId, projectId: project.id, actorId: u.id, type: "ATTENDANCE", message: `${u.name} recorded attendance`, detail: `${present} present${half ? `, ${half} half day` : ""} · ${d.date}` }, tx);
  });
  if (orphaned.length) await removeFiles(orphaned);
  refresh();
  return { message: `Attendance saved: ${present} present${half ? `, ${half} half day` : ""}${skipped ? ` · ${skipped} skipped (already on another site today)` : ""}` };
});

const newCardCode = () => `c${randomUUID().replace(/-/g, "").slice(0, 24)}`;

/** Gives a worker a new card code. The old printed card stops working at once. */
export const reissueCard = action(async (u, fd) => {
  assertManager(u);
  const { id } = z.object({ id: cuid("Worker") }).parse(obj(fd));
  const r = await prisma.worker.updateMany({ where: { id, companyId: u.companyId }, data: { cardCode: newCardCode() } });
  if (!r.count) throw new UserError("Worker not found.");
  refresh(); return { message: "New card issued. Print it and destroy the old one." };
});

const num = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();
/**
 * Card check-in: the supervisor scans the worker's QR card and photographs the worker holding it.
 * The server re-reads the QR code from the photo, stores the time (on the server's clock), GPS position
 * and distance from the site. Safe to retry: the phone sends the same clientId for the same check-in.
 */
export const markByCard = action(async (u, fd) => {
  assertOperations(u);
  const d = z.object({
    projectId: cuid("Project"), code: z.string().min(1, "Scan a worker's card first").max(64), status: z.enum(["PRESENT", "HALF"]),
    capturedAt: z.coerce.number().int().positive(), skew: z.coerce.number().int().min(-10 * 365 * 86400).max(10 * 365 * 86400).optional(),
    lat: num(-90, 90), lng: num(-180, 180), acc: num(0, 100_000), clientId: z.string().min(8).max(64),
  }).parse(obj(fd));
  const project = await assertProject(u, d.projectId);
  if (await prisma.attendance.findFirst({ where: { companyId: u.companyId, clientId: d.clientId }, select: { id: true } })) return { message: "Already received" };

  const photo = files(fd)[0];
  if (!photo) throw new UserError("Take a photo of the worker holding their card.");
  if (photo.size > MAX_PHOTO) throw new UserError("The photo must be under 10 MB.");
  const now = new Date(), capturedAt = new Date(d.capturedAt);
  const late = captureTimeProblem(capturedAt, now);
  if (late) throw new UserError(late);
  const day = parseDate(toInputDate(capturedAt))!;

  const code = parseCard(`ZUARI-W:${d.code}`);
  const worker = code ? await prisma.worker.findFirst({ where: { companyId: u.companyId, cardCode: code }, select: { id: true, name: true, active: true } }) : null;
  if (!worker) throw new UserError("This card isn't recognised. It may have been replaced by a newer card.");
  if (!worker.active) throw new UserError(`${worker.name} is marked inactive. Ask your project manager to reactivate them.`);
  const elsewhere = await prisma.attendance.findFirst({ where: { workerId: worker.id, date: day, projectId: { not: project.id } }, select: { project: { select: { name: true } } } });
  if (elsewhere) throw new UserError(`${worker.name} is already checked in at ${elsewhere.project.name} today.`);

  const buf = Buffer.from(await photo.arrayBuffer());
  const seen = parseCard(await readQr(buf));
  if (seen && seen !== code) throw new UserError("The photo shows a different worker's card. Retake it with the right card.");
  const stored = await storeImage(buf, u.companyId, project.id, "attendance");

  const gps = d.lat != null && d.lng != null ? { lat: d.lat, lng: d.lng } : null;
  const evidence = {
    method: "CARD" as const, clientId: d.clientId, photoKey: stored.key, photoMime: stored.mime, capturedAt, receivedAt: now, clockSkewS: d.skew ?? null,
    lat: gps?.lat ?? null, lng: gps?.lng ?? null, gpsAccuracyM: gps ? (d.acc ?? null) : null,
    distanceM: gps && project.latitude != null && project.longitude != null ? distanceM(gps, { lat: project.latitude, lng: project.longitude }) : null,
    cardInPhoto: seen === code, status: d.status, markedById: u.id, projectId: project.id,
  };
  const before = await prisma.attendance.findUnique({ where: { workerId_date: { workerId: worker.id, date: day } }, select: { photoKey: true } });
  try {
    await prisma.attendance.upsert({ where: { workerId_date: { workerId: worker.id, date: day } }, update: evidence, create: { ...evidence, companyId: u.companyId, workerId: worker.id, date: day } });
  } catch (e) { await removeFiles([stored.key]); throw e; }
  if (before?.photoKey) await removeFiles([before.photoKey]);
  refresh();
  return { message: `${worker.name}: ${d.status === "HALF" ? "half day" : "present"} at ${fmtTime(capturedAt)}` };
});
