import { describe, expect, it } from "vitest";
import QRCode from "qrcode";
import sharp from "sharp";
import { captureTimeProblem, cardPayload, distanceM, fmtDistance, parseCard, placeOf, SITE_RADIUS_M } from "@/lib/attendance-card";
import { readQr } from "@/lib/qr";

describe("worker card payload", () => {
  it("round-trips a card code", () => expect(parseCard(cardPayload("cabc123def456ghi789jkl012"))).toBe("cabc123def456ghi789jkl012"));
  it("ignores other QR codes and junk", () => {
    expect(parseCard("https://example.com")).toBeNull();
    expect(parseCard("ZUARI-W:")).toBeNull();
    expect(parseCard("ZUARI-W:../../etc")).toBeNull();
    expect(parseCard(null)).toBeNull();
  });
});

describe("location", () => {
  const site = { lat: 15.4909, lng: 73.8278 }; // Panaji
  it("measures distance", () => {
    expect(distanceM(site, site)).toBe(0);
    expect(distanceM(site, { lat: 15.4999, lng: 73.8278 })).toBeGreaterThan(990);
    expect(distanceM(site, { lat: 15.4999, lng: 73.8278 })).toBeLessThan(1010);
  });
  it("judges on/off site with an accuracy allowance", () => {
    expect(placeOf({ lat: null })).toBe("no_gps");
    expect(placeOf({ lat: 1, distanceM: null })).toBe("no_site");
    expect(placeOf({ lat: 1, distanceM: SITE_RADIUS_M - 1, gpsAccuracyM: 5 })).toBe("on_site");
    expect(placeOf({ lat: 1, distanceM: SITE_RADIUS_M + 50, gpsAccuracyM: 80 })).toBe("on_site");
    expect(placeOf({ lat: 1, distanceM: SITE_RADIUS_M + 500, gpsAccuracyM: 5000 })).toBe("off_site"); // allowance is capped
  });
  it("formats distance", () => { expect(fmtDistance(42.4)).toBe("42 m"); expect(fmtDistance(2345)).toBe("2.3 km"); });
});

describe("capture time", () => {
  const now = new Date("2026-12-23T04:00:00Z");
  it("accepts now and recent offline check-ins", () => {
    expect(captureTimeProblem(now, now)).toBeNull();
    expect(captureTimeProblem(new Date(now.getTime() - 2 * 864e5), now)).toBeNull();
  });
  it("rejects the future, very old and invalid times", () => {
    expect(captureTimeProblem(new Date(now.getTime() + 10 * 60e3), now)).toMatch(/future/);
    expect(captureTimeProblem(new Date(now.getTime() - 4 * 864e5), now)).toMatch(/3 days/);
    expect(captureTimeProblem(new Date(NaN), now)).toMatch(/valid/);
  });
});

describe("server QR check", () => {
  it("finds the card in a photo, even with the stamp band", async () => {
    const qr = await QRCode.toBuffer(cardPayload("ctestcard0000000000000001"), { width: 300, margin: 2 });
    // A 1200x1600 "photo": grey background, the card's QR in the middle, a dark stamp band at the bottom.
    const photo = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: "#8a8a8a" } })
      .composite([{ input: qr, left: 450, top: 700 }, { input: { create: { width: 1200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.6 } } }, left: 0, top: 1400 }])
      .jpeg({ quality: 80 }).toBuffer();
    expect(parseCard(await readQr(photo))).toBe("ctestcard0000000000000001");
  });
  it("returns null when there is no QR code or the file isn't an image", async () => {
    const blank = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#fff" } }).jpeg().toBuffer();
    expect(await readQr(blank)).toBeNull();
    expect(await readQr(Buffer.from("not an image"))).toBeNull();
  });
});
