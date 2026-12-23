// Worker ID cards: what the QR code holds, and how a check-in's location is judged.
// Pure functions, used by the phone (scanner) and the server (verification) alike.

/** Text inside the QR code on a worker's card. The prefix lets the scanner ignore unrelated QR codes. */
export const CARD_PREFIX = "ZUARI-W:";
export const cardPayload = (cardCode: string) => `${CARD_PREFIX}${cardCode}`;
/** The card code from scanned QR text, or null if it isn't a ZUARI worker card. */
export function parseCard(text: string | null | undefined): string | null {
  const t = (text ?? "").trim();
  if (!t.startsWith(CARD_PREFIX)) return null;
  const code = t.slice(CARD_PREFIX.length);
  return /^[a-z0-9]{8,40}$/i.test(code) ? code : null;
}

/** A check-in counts as on site within this distance of the project's coordinates (plus GPS accuracy, capped). */
export const SITE_RADIUS_M = 300;
const MAX_ACCURACY_ALLOWANCE_M = 200;

/** Great-circle distance in metres. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type Place = "on_site" | "off_site" | "no_gps" | "no_site";
export function placeOf(r: { lat?: number | null; distanceM?: number | null; gpsAccuracyM?: number | null }): Place {
  if (r.lat == null) return "no_gps";
  if (r.distanceM == null) return "no_site";
  return r.distanceM <= SITE_RADIUS_M + Math.min(r.gpsAccuracyM ?? 0, MAX_ACCURACY_ALLOWANCE_M) ? "on_site" : "off_site";
}
export const fmtDistance = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);

/** How far back an offline check-in may be dated, and how far ahead of the server clock is tolerated. */
export const MAX_OFFLINE_AGE_MS = 3 * 24 * 3600e3;
export const MAX_FUTURE_MS = 2 * 60e3;
/** Why a capture time can't be accepted, or null when it is fine. */
export function captureTimeProblem(capturedAt: Date, serverNow: Date): string | null {
  if (Number.isNaN(capturedAt.getTime())) return "The photo has no valid time.";
  if (capturedAt.getTime() > serverNow.getTime() + MAX_FUTURE_MS) return "The photo's time is in the future. Check the phone's date and time.";
  if (serverNow.getTime() - capturedAt.getTime() > MAX_OFFLINE_AGE_MS) return "This check-in is more than 3 days old and can't be accepted. Mark it from the office instead.";
  return null;
}
