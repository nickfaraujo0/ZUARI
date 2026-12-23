import { Card, CardHead, Chip } from "./ui";
import { fmtDistance, placeOf } from "@/lib/attendance-card";
import { fmtTime } from "@/lib/utils";

type Row = {
  id: string; status: string; capturedAt: Date | null; receivedAt: Date | null; clockSkewS: number | null; markedById: string;
  lat: number | null; lng: number | null; gpsAccuracyM: number | null; distanceM: number | null; cardInPhoto: boolean | null;
  worker: { name: string; trade: string };
};

const LATE_UPLOAD_MS = 10 * 60e3;
const SKEW_WARN_S = 120;
const mins = (ms: number) => (ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${(ms / 3600e3).toFixed(1)} h`);

/** Card check-ins for one project and day, with the evidence the office needs to trust them. */
export function CheckIns({ rows, markers, manual, day }: { rows: Row[]; markers: Record<string, string>; manual: number; day: string }) {
  const flagged = rows.filter((r) => placeOf(r) === "off_site" || r.cardInPhoto === false || r.lat == null).length;
  return (
    <Card>
      <CardHead title="ID card check-ins" sub={`${day} · ${rows.length} with photo${flagged ? ` · ${flagged} to check` : ""}${manual ? ` · ${manual} marked from the list without a photo` : ""}`} />
      {!rows.length ? <p className="border-t border-line px-5 py-6 text-sm text-muted">No card check-ins for this day. Supervisors scan worker ID cards from Attendance in ZUARI Site.</p> : (
        <ul className="divide-y divide-line/70 border-t border-line">
          {rows.map((r) => {
            const place = placeOf(r);
            const late = r.capturedAt && r.receivedAt ? r.receivedAt.getTime() - r.capturedAt.getTime() : 0;
            return (
              <li key={r.id} className="flex gap-4 px-5 py-3">
                <a href={`/api/attendance/${r.id}/photo`} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/attendance/${r.id}/photo?size=thumb`} alt={`Check-in photo of ${r.worker.name}`} loading="lazy" className="size-16 rounded-lg bg-stone-200 object-cover" />
                </a>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm"><span className="font-medium">{r.worker.name}</span> <span className="text-muted">· {r.worker.trade} · {r.status === "HALF" ? "Half day" : "Present"}</span></p>
                  <p className="text-xs text-muted">
                    {r.capturedAt ? fmtTime(r.capturedAt) : "—"}
                    {r.clockSkewS == null ? " (phone clock, not verified)" : Math.abs(r.clockSkewS) > SKEW_WARN_S ? ` (phone clock was ${mins(Math.abs(r.clockSkewS) * 1000)} ${r.clockSkewS > 0 ? "fast" : "slow"}, corrected)` : ""}
                    {late > LATE_UPLOAD_MS && ` · uploaded ${mins(late)} later (no signal)`}
                    {` · by ${markers[r.markedById] ?? "—"}`}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {place === "on_site" && <Chip tone="green">On site · {fmtDistance(r.distanceM!)}</Chip>}
                    {place === "off_site" && <Chip tone="red">{fmtDistance(r.distanceM!)} from site</Chip>}
                    {place === "no_gps" && <Chip tone="amber">No location</Chip>}
                    {place === "no_site" && <Chip>Site has no map location</Chip>}
                    {r.lat != null && <a href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noreferrer" className="text-xs text-river hover:underline">Map{r.gpsAccuracyM != null ? ` (±${Math.round(r.gpsAccuracyM)} m)` : ""}</a>}
                    {r.cardInPhoto ? <Chip tone="teal">Card in photo</Chip> : <Chip tone="amber">Card not readable in photo</Chip>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
