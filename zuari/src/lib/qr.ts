import "server-only";
import jsQR from "jsqr";

/** Reads the first QR code in a photo, or null. Downscales first: card QR codes are large and this keeps it fast. */
export async function readQr(buf: Buffer): Promise<string | null> {
  try {
    const { default: sharp } = await import("sharp");
    for (const width of [1200, 800]) {
      const { data, info } = await sharp(buf).rotate().resize({ width, withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const hit = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), info.width, info.height, { inversionAttempts: "dontInvert" });
      if (hit?.data) return hit.data;
    }
    return null;
  } catch { return null; } // unreadable image: the caller records "card not readable" instead of failing
}
