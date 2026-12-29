"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { randomUUID } from "node:crypto";
import { action, cuid, dateStr, files, obj, optId } from "@/lib/action";
import { assertManager, assertOperations, assertProject, UserError } from "@/lib/access";
import { logActivity, notify } from "@/lib/services";
import { fmtTime, parseDate, startOfToday, toInputDate } from "@/lib/utils";
import { captureTimeProblem, distanceM, parseCard, SITE_RADIUS_M } from "@/lib/attendance-card";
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
  const current = new Map((await prisma.attendance.findMany({ where: { companyId: u.companyId, date: day, projectId: project.id }, select: { workerId: true, status: true } })).map((a) => [a.workerId, a.status]));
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
      await tx.attendance.upsert({ where: { workerId_date: { workerId: r.id, date: day } }, update: current.get(r.id) === r.status ? { overtimeHours: r.ot } : { status: r.status as "PRESENT", overtimeHours: r.ot, markedById: u.id, projectId: project.id, fullStatus: null }, create: { companyId: u.companyId, projectId: project.id, workerId: r.id, date: day, status: r.status as "PRESENT", overtimeHours: r.ot, markedById: u.id } });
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
    cardInPhoto: seen === code, markedById: u.id, projectId: project.id,
  };
  const before = await prisma.attendance.findUnique({ where: { workerId_date: { workerId: worker.id, date: day } }, select: { photoKey: true, outAt: true } });
  // Until the evening check-out a full day counts as a half day; checking out applies `fullStatus`.
  const counted = before?.outAt || d.status === "HALF" ? { status: d.status, fullStatus: null } : { status: "HALF" as const, fullStatus: "PRESENT" as const };
  Object.assign(evidence, counted);
  try {
    await prisma.attendance.upsert({ where: { workerId_date: { workerId: worker.id, date: day } }, update: evidence, create: { ...evidence, companyId: u.companyId, workerId: worker.id, date: day } });
  } catch (e) { await removeFiles([stored.key]); throw e; }
  if (before?.photoKey) await removeFiles([before.photoKey]);
  refresh();
  return { message: `${worker.name}: checked in at ${fmtTime(capturedAt)}${counted.fullStatus ? " · full day once checked out this evening" : " · half day"}` };
});

/**
 * Evening check-out: the worker's card is scanned again (no photo) with the phone's GPS. Needs this morning's
 * check-in at the same site. Applies the morning's status, so the day counts in full. Safe to retry (clientId).
 */
export const checkOutByCard = action(async (u, fd) => {
  assertOperations(u);
  const d = z.object({
    projectId: cuid("Project"), code: z.string().min(1, "Scan a worker's card first").max(64),
    capturedAt: z.coerce.number().int().positive(), lat: num(-90, 90), lng: num(-180, 180), acc: num(0, 100_000), clientId: z.string().min(8).max(64),
  }).parse(obj(fd));
  const project = await assertProject(u, d.projectId);
  if (await prisma.attendance.findFirst({ where: { companyId: u.companyId, outClientId: d.clientId }, select: { id: true } })) return { message: "Already received" };
  const now = new Date(), outAt = new Date(d.capturedAt);
  const late = captureTimeProblem(outAt, now);
  if (late) throw new UserError(late.replace("photo's time", "scan's time").replace("The photo has", "The scan has"));
  const day = parseDate(toInputDate(outAt))!;
  const code = parseCard(`ZUARI-W:${d.code}`);
  const worker = code ? await prisma.worker.findFirst({ where: { companyId: u.companyId, cardCode: code }, select: { id: true, name: true } }) : null;
  if (!worker) throw new UserError("This card isn't recognised. It may have been replaced by a newer card.");
  const a = await prisma.attendance.findUnique({ where: { workerId_date: { workerId: worker.id, date: day } }, select: { id: true, projectId: true, status: true, fullStatus: true, capturedAt: true, outAt: true } });
  if (!a || a.status === "ABSENT") throw new UserError(`${worker.name} wasn't checked in this morning. Check them in first, or mark them from the list.`);
  if (a.projectId !== project.id) throw new UserError(`${worker.name} was checked in at another site today.`);
  if (a.capturedAt && outAt <= a.capturedAt) throw new UserError(`The check-out time is before ${worker.name}'s check-in. Check the phone's date and time.`);
  const gps = d.lat != null && d.lng != null ? { lat: d.lat, lng: d.lng } : null;
  await prisma.attendance.update({ where: { id: a.id }, data: {
    outAt, outReceivedAt: now, outClientId: d.clientId, outMarkedById: u.id,
    outLat: gps?.lat ?? null, outLng: gps?.lng ?? null, outGpsAccuracyM: gps ? (d.acc ?? null) : null,
    outDistanceM: gps && project.latitude != null && project.longitude != null ? distanceM(gps, { lat: project.latitude, lng: project.longitude }) : null,
    ...(a.fullStatus ? { status: a.fullStatus, fullStatus: null } : {}),
  } });
  refresh();
  const hrs = a.capturedAt ? (outAt.getTime() - a.capturedAt.getTime()) / 3600e3 : null;
  return { message: `${worker.name}: checked out at ${fmtTime(outAt)}${hrs != null ? ` · ${Math.floor(hrs)} h ${Math.round((hrs % 1) * 60)} min on site` : ""}${a.outAt ? " (updated)" : ""}` };
});

/** Counts a day in full although the worker didn't scan out in the evening (for example a phone with a flat battery). */
export const confirmFullDay = action(async (u, fd) => {
  assertOperations(u);
  const { id } = z.object({ id: cuid("Attendance") }).parse(obj(fd));
  const a = await prisma.attendance.findFirst({ where: { id, companyId: u.companyId }, select: { id: true, projectId: true, fullStatus: true, date: true, worker: { select: { name: true } } } });
  if (!a) throw new UserError("Attendance not found.");
  await assertProject(u, a.projectId);
  if (!a.fullStatus) return { message: "Already counted" };
  await prisma.attendance.update({ where: { id: a.id }, data: { status: a.fullStatus, fullStatus: null, confirmedById: u.id } });
  await logActivity({ companyId: u.companyId, projectId: a.projectId, actorId: u.id, type: "ATTENDANCE", message: `${u.name} counted a full day for ${a.worker.name} without an evening check-out`, detail: toInputDate(a.date) });
  refresh();
  return { message: `${a.worker.name}: counted as a full day` };
});

/**
 * Sends the Directors a summary of this morning's check-ins or this evening's check-outs at one site.
 * Sending again replaces the earlier notification, so they always see the latest numbers.
 */
export const sendAttendanceSummary = action(async (u, fd) => {
  assertOperations(u);
  const d = z.object({ projectId: cuid("Project"), session: z.enum(["morning", "evening"]) }).parse(obj(fd));
  const project = await assertProject(u, d.projectId);
  const today = startOfToday();
  const rows = await prisma.attendance.findMany({ where: { companyId: u.companyId, projectId: project.id, date: today }, select: { status: true, method: true, capturedAt: true, distanceM: true, outAt: true, outDistanceM: true, fullStatus: true } });
  const here = rows.filter((r) => r.status !== "ABSENT");
  if (!here.length) throw new UserError("Nobody has been checked in at this site today yet.");
  const far = (m: number | null) => m != null && m > SITE_RADIUS_M;
  const istMin = (t: Date) => { const x = new Date(t.getTime() + 5.5 * 3600e3); return x.getUTCHours() * 60 + x.getUTCMinutes(); };
  let title: string, body: string;
  if (d.session === "morning") {
    const late = here.filter((r) => r.capturedAt && istMin(r.capturedAt) > 9 * 60).length, outside = here.filter((r) => far(r.distanceM)).length;
    const absent = rows.length - here.length;
    title = `Morning attendance · ${project.name}`;
    body = [`${here.length} checked in`, late && `${late} after 9:00 am`, outside && `${outside} outside the site area`, absent && `${absent} absent`, `sent by ${u.name}`].filter(Boolean).join(" · ");
  } else {
    const out = here.filter((r) => r.outAt).length, missing = here.filter((r) => r.method === "CARD" && !r.outAt).length, outside = here.filter((r) => r.outAt && far(r.outDistanceM)).length;
    title = `Evening attendance · ${project.name}`;
    body = [`${out} of ${here.length} checked out`, missing && `${missing} without check-out, counted as half day`, outside && `${outside} checked out away from site`, `sent by ${u.name}`].filter(Boolean).join(" · ");
  }
  const directors = await prisma.user.findMany({ where: { companyId: u.companyId, active: true, OR: [{ role: "DIRECTOR" }, { extraRoles: { has: "DIRECTOR" } }] }, select: { id: true } });
  const dedupeKey = `attendance:${project.id}:${toInputDate(today)}:${d.session}`;
  await prisma.notification.deleteMany({ where: { companyId: u.companyId, dedupeKey } });
  await notify(u.companyId, directors.map((x) => x.id), { type: "ATTENDANCE", title, body, href: `/attendance?site=${project.id}&period=7d`, dedupeKey }, u.viewer ? undefined : u.id);
  await logActivity({ companyId: u.companyId, projectId: project.id, actorId: u.id, type: "ATTENDANCE", message: `${u.name} sent the ${d.session} attendance to the Directors`, detail: body });
  refresh();
  const n = directors.filter((x) => u.viewer || x.id !== u.id).length;
  return { message: n ? `Sent to ${n} Director${n === 1 ? "" : "s"}` : "There are no other Directors to notify." };
});
