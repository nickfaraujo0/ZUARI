// Demo workforce and two months of attendance, so the Attendance reports have something realistic to show:
// Sundays off, a public holiday, a monsoon-style rain day, lighter Saturdays, overtime on slab-pour days,
// workers who joined or left mid-period, and ID-card check-ins (photo + GPS) for the last working week.
import type { AttendanceStatus, Prisma, PrismaClient } from "@prisma/client";
import { checkinPhoto } from "./scene";
import { storeImage } from "../src/lib/storage";

type Ctx = { prisma: PrismaClient; co: string; U: Record<string, string>; day: (n: number) => Date; IST: number; P: Record<string, { id: string; latitude: number | null; longitude: number | null }>; CON: Record<string, string> };

const rand = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const DONA = "Dona Paula Villa", CAND = "Candolim Residence", PAN = "Panaji Commercial Centre";
const HISTORY = 62; // days back from today
const CARD_DAYS = 7; // the most recent days checked in by ID card
const HOLIDAYS = ["12-19"]; // Goa Liberation Day: sites closed
const metres = (a: [number, number], b: [number, number]) => { const R = 6371e3, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

// [name, trade, day rate, contractor, site, reliability 0–1, joined (days ago) | null, left (days ago) | null]
type W = [string, string, number, string | null, string, number, number | null, number | null];
const WORKERS: W[] = [
  ["Ramesh Gaonkar", "Mason", 900, null, DONA, 0.96, null, null], ["Sunil Naik", "Mason", 900, null, DONA, 0.9, null, null], ["Prakash Velip", "Helper", 600, null, DONA, 0.85, null, null], ["Anil Kamat", "Helper", 600, null, DONA, 0.8, null, null],
  ["Deepak Shirodkar", "Electrician", 1000, "Fernandes Electricals", DONA, 0.93, null, null], ["Manoj Salgaonkar", "Plumber", 950, "Goa Plumbing Works", DONA, 0.9, null, null], ["Rajesh Fal Desai", "Carpenter", 1000, "Sahyadri Interiors", DONA, 0.88, 21, null], ["Vinod Borkar", "Painter", 850, "Sahyadri Interiors", DONA, 0.9, 14, null],
  ["Kiran Morajkar", "Tile setter", 950, "Sahyadri Interiors", DONA, 0.92, 24, null], ["Shabbir Mulla", "Helper", 600, null, DONA, 0.75, null, 30],
  ["Santosh Parab", "Mason", 900, "Konkan Civil Contractors", CAND, 0.9, null, null], ["Ganesh Mandrekar", "Helper", 600, "Konkan Civil Contractors", CAND, 0.82, null, null], ["Lucas Fernandes", "Bar bender", 850, null, CAND, 0.9, null, null], ["Ashok Gawas", "Electrician", 1000, "Fernandes Electricals", CAND, 0.9, null, null], ["Ismail Shaikh", "Helper", 600, null, CAND, 0.7, null, null],
  ["Tukaram Harmalkar", "Mason", 900, "Konkan Civil Contractors", CAND, 0.88, null, null], ["Francis D'Costa", "Plumber", 950, "Goa Plumbing Works", CAND, 0.9, 10, null], ["Raju Yadav", "Helper", 600, "Konkan Civil Contractors", CAND, 0.78, null, null],
  ["Dattaram Kerkar", "Mason", 900, "Konkan Civil Contractors", PAN, 0.94, null, null], ["Yogesh Lotlikar", "Mason", 900, null, PAN, 0.9, null, null], ["Nilesh Chodankar", "Bar bender", 850, null, PAN, 0.92, null, null], ["Ravi Kumar", "Helper", 600, null, PAN, 0.8, null, null],
  ["Salim Khan", "Helper", 600, null, PAN, 0.84, null, null], ["Bhaskar Sawant", "Machine operator", 1100, null, PAN, 0.95, null, null], ["Mahesh Raut", "Helper", 600, null, PAN, 0.76, null, null], ["Sanjay Bhonsle", "Bar bender", 850, null, PAN, 0.9, null, null],
  ["Pandurang Gaude", "Shuttering carpenter", 950, "Konkan Civil Contractors", PAN, 0.9, null, null], ["Arjun Patil", "Shuttering carpenter", 950, "Konkan Civil Contractors", PAN, 0.86, null, null], ["Mohan Lal", "Helper", 600, null, PAN, 0.72, null, null], ["Rohit Kundaikar", "Welder", 1050, null, PAN, 0.9, 18, null],
];

export async function seedAttendance({ prisma, co, U, day, IST, P, CON }: Ctx) {
  const r = rand(11);
  const dow = (d: Date) => new Date(d.getTime() + IST).getUTCDay();
  const md = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(5, 10);
  const rainDay = day(-9), pours: Record<string, number[]> = { [PAN]: [-3, -11, -24, -38, -52], [CAND]: [-17, -45], [DONA]: [] };
  const marker = U.vivek;
  let photoN = 0;

  for (const [name, trade, rate, con, site, rel, joined, left] of WORKERS) {
    const w = await prisma.worker.create({ data: { companyId: co, name, trade, dailyRate: rate, contractorId: con ? CON[con] : null, phone: "+91 97650 " + String(10000 + Math.floor(r() * 89999)), active: left == null } });
    const proj = P[site];
    const rows: Prisma.AttendanceCreateManyInput[] = [];
    for (let i = HISTORY - 1; i >= 0; i--) {
      if (joined != null && i > joined) continue;
      if (left != null && i < left) continue;
      const d = day(-i);
      if (dow(d) === 0 || HOLIDAYS.includes(md(d))) continue;
      let x = r();
      if (d.getTime() === rainDay.getTime()) x = x * 0.5 + 0.5; // heavy rain: many stay home
      const sat = dow(d) === 6;
      const status: AttendanceStatus = x < rel - (sat ? 0.08 : 0) ? "PRESENT" : x < rel + (sat ? 0.12 : 0.05) ? "HALF" : "ABSENT";
      const pour = pours[site]?.includes(-i);
      const overtimeHours = status !== "PRESENT" ? 0 : pour ? 2 + Math.floor(r() * 3) : r() < 0.06 ? 2 : 0;
      const base = { companyId: co, projectId: proj.id, workerId: w.id, date: d, status, overtimeHours, markedById: marker };
      if (i < CARD_DAYS && status !== "ABSENT" && proj.latitude != null && proj.longitude != null && r() < 0.88) {
        // ID card check-in: photo, server time, GPS near the site (a few from the road outside, to show the flag).
        const late = r() < 0.12 ? 25 + Math.floor(r() * 50) : 0;
        const mins = 7 * 60 + 35 + Math.floor(r() * 80) + late; // 7:35–8:55, some later
        const capturedAt = new Date(Math.min(d.getTime() + mins * 60000, Date.now() - 120_000));
        const far = r() < 0.04;
        const spread = far ? 0.004 + r() * 0.002 : r() * 0.0012;
        const ang = r() * Math.PI * 2, lat = proj.latitude + Math.sin(ang) * spread, lng = proj.longitude + Math.cos(ang) * spread;
        const img = await storeImage(await checkinPhoto(name, ++photoN), co, proj.id, "attendance");
        // Evening check-out (card + GPS): most check out 5:15–6:40 pm; a few forget, and today's haven't happened yet.
        const outMins = status === "HALF" ? 13 * 60 + Math.floor(r() * 30) : 17 * 60 + 15 + Math.floor(r() * 85);
        const outAt = new Date(d.getTime() + outMins * 60000);
        const forgot = r() < 0.07, checkedOut = !forgot && outAt.getTime() < Date.now() - 60_000;
        const oAng = r() * Math.PI * 2, oSpread = r() < 0.03 ? 0.004 : r() * 0.001, oLat = proj.latitude + Math.sin(oAng) * oSpread, oLng = proj.longitude + Math.cos(oAng) * oSpread;
        const out = checkedOut
          ? { outAt, outReceivedAt: new Date(outAt.getTime() + 3000), outClientId: `seed-out-${w.id}-${i}`, outMarkedById: marker, outLat: oLat, outLng: oLng, outGpsAccuracyM: 8 + Math.round(r() * 15), outDistanceM: Math.round(metres([proj.latitude, proj.longitude], [oLat, oLng])) }
          : {};
        const counted = status === "PRESENT" && !checkedOut ? { status: "HALF" as const, fullStatus: "PRESENT" as const } : {};
        rows.push({ ...base, ...out, ...counted, method: "CARD" as const, photoKey: img.key, photoMime: img.mime, capturedAt, receivedAt: new Date(capturedAt.getTime() + (r() < 0.15 ? 3600e3 : 4000)), clockSkewS: Math.round((r() - 0.5) * 40), lat, lng, gpsAccuracyM: 6 + Math.round(r() * 20), distanceM: Math.round(metres([proj.latitude, proj.longitude], [lat, lng])), cardInPhoto: r() > 0.06 });
      } else rows.push({ ...base, method: "MANUAL" as const });
    }
    await prisma.attendance.createMany({ data: rows });
  }

  // What the Directors receive when the Site Engineer taps "Send to Directors": yesterday evening's and this morning's summaries.
  const directors = (await prisma.user.findMany({ where: { companyId: co, role: "DIRECTOR" }, select: { id: true } })).map((u) => u.id);
  const name = (await prisma.user.findUniqueOrThrow({ where: { id: marker }, select: { name: true } })).name;
  const ist = (t: Date) => { const x = new Date(t.getTime() + IST); return x.getUTCHours() * 60 + x.getUTCMinutes(); };
  let yest = day(-1);
  while (dow(yest) === 0 || HOLIDAYS.includes(md(yest))) yest = new Date(yest.getTime() - 864e5);
  for (const site of [DONA, CAND, PAN]) {
    const p = P[site];
    for (const [d, session] of [[yest, "evening"], [day(0), "morning"]] as const) {
      const at = new Date(d.getTime() + (session === "morning" ? 9 * 60 + 20 : 18 * 60 + 50) * 60000);
      if (at.getTime() > Date.now()) continue;
      const rows = await prisma.attendance.findMany({ where: { projectId: p.id, date: d }, select: { status: true, method: true, capturedAt: true, distanceM: true, outAt: true } });
      const here = rows.filter((x) => x.status !== "ABSENT");
      if (!here.length) continue;
      const body = session === "morning"
        ? [`${here.length} checked in`, here.filter((x) => x.capturedAt && ist(x.capturedAt) > 540).length && `${here.filter((x) => x.capturedAt && ist(x.capturedAt) > 540).length} after 9:00 am`, here.filter((x) => (x.distanceM ?? 0) > 300).length && `${here.filter((x) => (x.distanceM ?? 0) > 300).length} outside the site area`, rows.length - here.length && `${rows.length - here.length} absent`, `sent by ${name}`]
        : [`${here.filter((x) => x.outAt).length} of ${here.length} checked out`, here.filter((x) => x.method === "CARD" && !x.outAt).length && `${here.filter((x) => x.method === "CARD" && !x.outAt).length} without check-out, counted as half day`, `sent by ${name}`];
      await prisma.notification.createMany({ data: directors.map((userId) => ({ companyId: co, userId, type: "ATTENDANCE", title: `${session === "morning" ? "Morning" : "Evening"} attendance · ${site}`, body: body.filter(Boolean).join(" · "), href: `/attendance?site=${p.id}&period=7d`, dedupeKey: `attendance:${p.id}:${new Date(d.getTime() + IST).toISOString().slice(0, 10)}:${session}`, createdAt: at })) });
    }
  }
}
