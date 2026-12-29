"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import jsQR from "jsqr";
import { AlertTriangle, Camera, CheckCircle2, ImagePlus, List, Loader2, LogOut, MapPin, RotateCcw, ScanLine, Sun, Sunset } from "lucide-react";
import { checkOutByCard, markByCard } from "@/actions/workforce";
import { AttendanceNotify } from "./attendance-notify";
import { parseCard, type Session } from "@/lib/attendance-card";
import { enqueue } from "@/lib/outbox";
import { cn } from "@/lib/utils";
import { useT } from "./i18n";
import { tick } from "./toast";

type Worker = { code: string; name: string; trade: string };
type Marked = { code: string; status: string; time: string; photo: boolean; out?: string; pending?: boolean };
type Fix = { lat: number; lng: number; acc: number; at: number };
type Shot = { blob: Blob; url: string; worker: Worker; capturedAt: number };

const TZ = "Asia/Kolkata";
const GPS_STALE_MS = 5 * 60e3;
const SKEW_KEY = "zuari:clock-offset";
const SCAN_EVERY_MS = 250;
const CARD_LOST_MS = 1500;

/**
 * Phone clock correction: offset (ms) to add to Date.now() to get the server's time. Measured against /api/time
 * when online and remembered for offline use, since a phone's clock error barely changes over a few days.
 */
function useClockOffset() {
  const ref = useRef<{ offset: number; verified: boolean }>({ offset: 0, verified: false });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SKEW_KEY) ?? "null");
      if (saved && Date.now() - saved.at < 7 * 864e5) ref.current = { offset: saved.offset, verified: true };
    } catch {}
    const t0 = Date.now();
    fetch("/api/time", { cache: "no-store" }).then((r) => r.json()).then(({ now }: { now: number }) => {
      const t1 = Date.now();
      if (t1 - t0 > 5000) return; // too slow to measure accurately
      const offset = now + (t1 - t0) / 2 - t1;
      ref.current = { offset, verified: true };
      try { localStorage.setItem(SKEW_KEY, JSON.stringify({ offset, at: t1 })); } catch {}
    }).catch(() => { /* offline: keep the remembered offset, or the phone's own clock */ });
  }, []);
  return ref;
}

const fmtStamp = (ms: number) => new Date(ms).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: TZ });
const fmtClock = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).toUpperCase();

/** Prints who, when and where onto the photo itself, so the evidence survives being forwarded or printed. */
function stamp(c: HTMLCanvasElement, lines: string[]) {
  const g = c.getContext("2d")!;
  const fs = Math.max(14, Math.round(c.width / 38)), lh = Math.round(fs * 1.35), pad = Math.round(fs * 0.7);
  const h = lines.length * lh + pad * 2;
  g.fillStyle = "rgba(0,0,0,0.6)";
  g.fillRect(0, c.height - h, c.width, h);
  g.fillStyle = "#fff";
  g.textBaseline = "top";
  lines.forEach((l, i) => { g.font = `${i === 0 ? "600 " : ""}${fs}px system-ui, sans-serif`; g.fillText(l, pad, c.height - h + pad + i * lh, c.width - pad * 2); });
}

/** Draws a frame (video or image) to a canvas no larger than `max` on its longest edge. */
function toCanvas(src: CanvasImageSource, w: number, h: number, max: number) {
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext("2d", { willReadFrequently: true })!.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const readCode = (c: HTMLCanvasElement) => {
  const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height);
  return parseCard(jsQR(d.data, d.width, d.height, { inversionAttempts: "dontInvert" })?.data);
};

export function CardScanner({ projectId, projectName, userId, workers, marked: initial, total, hasSiteLocation, session, sent }: {
  projectId: string; projectName: string; userId: string; workers: Worker[]; marked: Marked[]; total: number; hasSiteLocation: boolean;
  /** Which scan the screen opens on (by time of day); the supervisor can switch. */
  session: Session; sent: Partial<Record<Session, string>>;
}) {
  const tr = useT();
  const clock = useClockOffset();
  const video = useRef<HTMLVideoElement>(null), still = useRef<HTMLInputElement>(null);
  const byCode = useRef(new Map(workers.map((w) => [w.code, w])));
  const lastSeen = useRef(0);
  const [cam, setCam] = useState<"starting" | "on" | "off">("starting");
  const [fix, setFix] = useState<Fix | null>(null);
  const [gpsError, setGpsError] = useState("");
  const [card, setCard] = useState<{ code: string; worker?: Worker } | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const [marked, setMarked] = useState<Marked[]>(initial);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();
  const [mode, setMode] = useState<Session>(session);
  const fixRef = useRef<Fix | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(id); }, []);

  // GPS: watch continuously so a fresh position is ready the moment the photo is taken.
  useEffect(() => {
    if (!("geolocation" in navigator)) { queueMicrotask(() => setGpsError("This phone can't share its location.")); return; }
    const id = navigator.geolocation.watchPosition(
      (p) => { const f = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; fixRef.current = f; setFix(f); setGpsError(""); },
      (e) => setGpsError(e.code === e.PERMISSION_DENIED ? "Location is blocked. Allow location for this site in the browser settings." : "Can't get a location fix yet."),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // Live camera. Needs https (or localhost); otherwise we fall back to the phone's camera app.
  useEffect(() => {
    let stream: MediaStream | null = null, stopped = false;
    if (!navigator.mediaDevices?.getUserMedia) { queueMicrotask(() => setCam("off")); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(async (s) => {
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); }
        setCam("on");
      })
      .catch(() => setCam("off"));
    return () => { stopped = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  // Look for a card a few times a second while the live view is showing.
  useEffect(() => {
    if (cam !== "on" || shot) return;
    const id = setInterval(() => {
      const v = video.current;
      if (!v || v.readyState < 2 || !v.videoWidth) return;
      const code = readCode(toCanvas(v, v.videoWidth, v.videoHeight, 640));
      if (code) { lastSeen.current = Date.now(); setCard((c) => (c?.code === code ? c : { code, worker: byCode.current.get(code) })); }
      else if (Date.now() - lastSeen.current > CARD_LOST_MS) setCard((c) => (c ? null : c));
    }, SCAN_EVERY_MS);
    return () => clearInterval(id);
  }, [cam, shot]);

  async function finish(c: HTMLCanvasElement, w: Worker) {
    const capturedAt = Date.now() + clock.current.offset;
    const f = fixRef.current, fresh = f && Date.now() - f.at < GPS_STALE_MS ? f : null;
    stamp(c, [
      `${w.name} · ${w.trade}`,
      `${fmtStamp(capturedAt)} IST${clock.current.verified ? "" : " (phone clock)"}`,
      fresh ? `${fresh.lat.toFixed(5)}, ${fresh.lng.toFixed(5)}  ±${Math.round(fresh.acc)} m` : "Location not available",
      `${projectName} · ZUARI`,
    ]);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.85));
    if (!blob) { setError("Couldn't save the photo. Try again."); return; }
    setError(""); setShot({ blob, url: URL.createObjectURL(blob), worker: w, capturedAt });
  }

  function capture() {
    const v = video.current;
    if (!v || !card?.worker) return;
    const c = toCanvas(v, v.videoWidth, v.videoHeight, 1600);
    const again = readCode(c);
    if (again && again !== card.code) { setError("A different card came into view. Hold one card and try again."); return; }
    finish(c, card.worker);
  }

  async function fromFile(file: File | undefined) {
    if (!file) return;
    setError("");
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const c = toCanvas(img, img.naturalWidth, img.naturalHeight, 1600);
      const code = readCode(c) ?? readCode(toCanvas(img, img.naturalWidth, img.naturalHeight, 900));
      const w = code ? byCode.current.get(code) : undefined;
      if (!code) setError("No worker card found in that photo. Hold the card flat, closer to the camera, in good light.");
      else if (!w) setError("That card isn't recognised. It may have been replaced by a newer card.");
      else if (mode === "evening") checkOut(w);
      else await finish(c, w);
    } catch { setError("Couldn't read that photo. Try again."); }
    finally { URL.revokeObjectURL(url); }
  }

  const retake = () => { if (shot) URL.revokeObjectURL(shot.url); setShot(null); setCard(null); setError(""); };

  function save(status: "PRESENT" | "HALF") {
    if (!shot) return;
    const clientId = crypto.randomUUID();
    const f = fixRef.current, fresh = f && Date.now() - f.at < GPS_STALE_MS ? f : null;
    const fd = new FormData();
    fd.set("projectId", projectId); fd.set("code", shot.worker.code); fd.set("status", status); fd.set("capturedAt", String(Math.round(shot.capturedAt)));
    if (clock.current.verified) fd.set("skew", String(Math.round(-clock.current.offset / 1000)));
    if (fresh) { fd.set("lat", String(fresh.lat)); fd.set("lng", String(fresh.lng)); fd.set("acc", String(Math.round(fresh.acc))); }
    const file = new File([shot.blob], `checkin-${Date.now()}.jpg`, { type: "image/jpeg" });
    const done = (queued: boolean) => {
      const entry: Marked = { code: shot.worker.code, status, time: fmtClock(shot.capturedAt), photo: true, pending: status === "PRESENT" };
      setMarked((m) => [entry, ...m.filter((x) => x.code !== entry.code)]);
      setNote(`${shot.worker.name}: ${status === "HALF" ? tr("half day") : tr("present")}${queued ? ` · ${tr("saved on this phone, uploads when there's signal")}` : ""}`);
      tick(); retake();
    };
    const queueIt = async () => {
      try {
        await enqueue({ id: clientId, userId, kind: "card", label: `${tr("Check-in")} · ${shot.worker.name}`, fields: [...fd.entries()].filter((e): e is [string, string] => typeof e[1] === "string"), photos: [file], createdAt: Date.now() });
        done(true);
      } catch { setError("Couldn't save on this phone. Free some storage and try again."); }
    };
    fd.set("clientId", clientId); fd.append("photos", file);
    start(async () => {
      if (!navigator.onLine) return queueIt();
      try {
        const res = await markByCard(null, fd);
        if (res?.error) setError(res.error); else done(false);
      } catch { await queueIt(); }
    });
  }

  /** Evening: card + GPS only. Applies the morning's status on the server. */
  function checkOut(w: Worker) {
    const clientId = crypto.randomUUID(), outAt = Date.now() + clock.current.offset;
    const f = fixRef.current, fresh = f && Date.now() - f.at < GPS_STALE_MS ? f : null;
    const fd = new FormData();
    fd.set("projectId", projectId); fd.set("code", w.code); fd.set("capturedAt", String(Math.round(outAt))); fd.set("clientId", clientId);
    if (fresh) { fd.set("lat", String(fresh.lat)); fd.set("lng", String(fresh.lng)); fd.set("acc", String(Math.round(fresh.acc))); }
    const done = (msg: string) => {
      setMarked((m) => m.map((x) => (x.code === w.code ? { ...x, out: fmtClock(outAt), pending: false } : x)));
      setError(""); setNote(msg); tick(); setCard(null); lastSeen.current = 0;
    };
    const queueIt = async () => {
      try {
        await enqueue({ id: clientId, userId, kind: "cardout", label: `${tr("Check-out")} · ${w.name}`, fields: [...fd.entries()].filter((e): e is [string, string] => typeof e[1] === "string"), photos: [], createdAt: Date.now() });
        done(`${w.name}: ${tr("checked out")} · ${tr("saved on this phone, uploads when there's signal")}`);
      } catch { setError("Couldn't save on this phone. Free some storage and try again."); }
    };
    start(async () => {
      if (!navigator.onLine) return queueIt();
      try {
        const res = await checkOutByCard(null, fd);
        if (res?.error) setError(res.error); else done(res?.message ?? `${w.name}: ${tr("checked out")}`);
      } catch { await queueIt(); }
    });
  }

  const already = shot ? marked.find((m) => m.code === shot.worker.code) : card?.worker ? marked.find((m) => m.code === card.code) : undefined;
  const gpsFresh = fix && now - fix.at < GPS_STALE_MS; // re-checked every 15 s
  const names = new Map(workers.map((w) => [w.code, w.name]));

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label={tr("Which scan")} className="grid grid-cols-2 gap-1 rounded-2xl bg-white p-1 ring-1 ring-line">
        {([["morning", tr("Morning in"), Sun], ["evening", tr("Evening out"), Sunset]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => { setMode(k); retake(); setNote(""); }} className={cn("flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold", mode === k ? "bg-river text-ivory" : "text-muted")}><Icon className="size-4" />{label}</button>
        ))}
      </div>
      <p className="-mt-1 text-xs text-muted">{mode === "morning" ? tr("Photo of the worker holding their card, with location. A full day counts once they check out this evening.") : tr("Scan each worker's card as they leave. No photo needed; location is recorded.")}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium ring-1 ring-inset",
          gpsFresh ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : gpsError ? "bg-red-50 text-red-800 ring-red-200" : "bg-amber-50 text-amber-900 ring-amber-200")}>
          <MapPin className="size-4" />{gpsFresh ? `${tr("Location")} ±${Math.round(fix!.acc)} m` : gpsError ? tr("Location off") : tr("Finding location…")}
        </span>
        {!hasSiteLocation && <span className="text-xs text-muted">{tr("This project has no map location, so distance from site can't be checked.")}</span>}
      </div>
      {gpsError && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">{tr(gpsError)}</p>}

      {shot ? (
        <div className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot.url} alt={`Check-in photo of ${shot.worker.name}`} className="w-full rounded-2xl" />
          <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <p className="text-lg font-semibold">{shot.worker.name}</p>
            <p className="text-sm text-muted">{shot.worker.trade} · {fmtStamp(shot.capturedAt)}</p>
            {already && <p className="mt-2 text-sm text-amber-800">{tr("Already checked in at")} {already.time}. {tr("Saving replaces it.")}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={busy} onClick={() => save("PRESENT")} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-river text-base font-semibold text-ivory disabled:opacity-50">{busy ? <Loader2 className="size-5 animate-spin" /> : <CheckCircle2 className="size-5" />}{tr("Present")}</button>
            <button type="button" disabled={busy} onClick={() => save("HALF")} className="h-16 rounded-2xl border-2 border-river bg-white text-base font-semibold text-river disabled:opacity-50">{tr("Half day")}</button>
          </div>
          <button type="button" disabled={busy} onClick={retake} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-medium text-muted"><RotateCcw className="size-4" />{tr("Retake")}</button>
        </div>
      ) : cam !== "off" ? (
        <div className="space-y-3">
          <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-black">
            <video ref={video} playsInline muted autoPlay className="size-full object-cover" />
            <div className="pointer-events-none absolute inset-x-[12%] top-[38%] bottom-[22%] rounded-2xl border-2 border-dashed border-white/70" />
            <p className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/60 to-transparent p-3 text-center text-sm text-white">{mode === "morning" ? tr("Worker holds the card at chest height. Face and card both in the picture.") : tr("Hold the worker's card in the frame to check them out.")}</p>
            {cam === "starting" && <p className="absolute inset-0 flex items-center justify-center text-sm text-white/80"><Loader2 className="mr-2 size-4 animate-spin" />{tr("Starting camera…")}</p>}
            <div className={cn("absolute inset-x-3 bottom-3 rounded-xl px-4 py-3 text-sm font-medium",
              !card ? "bg-black/55 text-white" : card.worker ? "bg-emerald-600 text-white" : "bg-red-600 text-white")}>
              {!card ? <span className="flex items-center gap-2"><ScanLine className="size-4" />{tr("Looking for a card…")}</span>
                : card.worker ? <span>{card.worker.name} · {card.worker.trade}{already ? ` · ${tr("in at")} ${already.time}${already.out ? ` · ${tr("out at")} ${already.out}` : ""}` : mode === "evening" ? ` · ${tr("not checked in today")}` : ""}</span>
                : tr("Card not recognised. It may have been replaced.")}
            </div>
          </div>
          {mode === "morning"
            ? <button type="button" onClick={capture} disabled={!card?.worker} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-river text-base font-semibold text-ivory disabled:opacity-40"><Camera className="size-6" />{tr("Take check-in photo")}</button>
            : <button type="button" onClick={() => card?.worker && checkOut(card.worker)} disabled={!card?.worker || busy} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-river text-base font-semibold text-ivory disabled:opacity-40">{busy ? <Loader2 className="size-6 animate-spin" /> : <LogOut className="size-6" />}{card?.worker ? `${tr("Check out")} ${card.worker.name.split(" ")[0]}` : tr("Check out")}</button>}
          <button type="button" onClick={() => still.current?.click()} className="w-full text-center text-sm font-medium text-river underline">{mode === "morning" ? tr("Camera not working? Use the phone's camera instead") : tr("Camera not working? Photograph the card with the phone's camera")}</button>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl bg-white p-5 text-center ring-1 ring-line">
          <p className="text-sm text-muted">{mode === "morning" ? tr("Take a photo of the worker holding their card. The card must be clearly visible.") : tr("Photograph the worker's card to check them out. The photo isn't kept.")}</p>
          <button type="button" onClick={() => still.current?.click()} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-river text-base font-semibold text-ivory"><ImagePlus className="size-6" />{mode === "morning" ? tr("Take check-in photo") : tr("Scan card to check out")}</button>
        </div>
      )}
      <input ref={still} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = ""; }} />

      {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{tr(error)}</p>}
      {note && !error && <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />{note}</p>}

      <div className="rounded-2xl bg-white ring-1 ring-line">
        <p className="border-b border-line px-4 py-3 text-xs font-medium uppercase tracking-[0.14em] text-muted">{mode === "morning" ? `${tr("Checked in today")} · ${marked.length} / ${total}` : `${tr("Checked out")} · ${marked.filter((m) => m.out).length} / ${marked.length}`}</p>
        <ul className="divide-y divide-line/70">
          {(mode === "evening" ? [...marked].sort((a, b) => Number(!!a.out) - Number(!!b.out)) : marked).map((m) => (
            <li key={m.code} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 truncate font-medium">{names.get(m.code) ?? "—"}</span>
              <span className="shrink-0 text-right text-muted">
                {m.status === "ABSENT" ? tr("Absent") : <>{m.photo ? <>{tr("in")} {m.time}</> : tr("marked from the list")}{m.out ? <> · {tr("out")} {m.out}</> : m.photo && <span className="text-amber-700"> · {tr("not out yet")}</span>}</>}
                {m.pending && !m.out && <span className="block text-[11px] text-amber-700">{tr("half day until checked out")}</span>}
              </span>
            </li>))}
          {!marked.length && <li className="px-4 py-6 text-center text-sm text-muted">{tr("Nobody yet. Scan the first card.")}</li>}
        </ul>
      </div>

      <AttendanceNotify projectId={projectId} session={mode} sentAt={sent[mode]} disabled={!marked.length} />
      <Link href={`?project=${projectId}&mode=list`} className="flex h-12 items-center justify-center gap-2 text-sm font-medium text-muted"><List className="size-4" />{tr("Mark from the list instead (no photo)")}</Link>
    </div>
  );
}
