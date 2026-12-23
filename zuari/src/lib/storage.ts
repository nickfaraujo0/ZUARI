import "server-only";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { UserError } from "./errors";

/**
 * Where files live. With S3_BUCKET set, everything goes to an S3-compatible bucket (AWS S3, Cloudflare R2,
 * Backblaze B2, MinIO). Without it, files go to UPLOAD_DIR on local disk, which is fine for development and a
 * single server with a persistent volume. The key layout is identical, so you can copy a folder into a bucket.
 */
const ROOT = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? "./uploads");
const BUCKET = process.env.S3_BUCKET;
export const storageDriver = BUCKET ? "s3" : "local";
export const MAX_PHOTO = 10 * 1024 * 1024;
export const MAX_PHOTOS = 8;
/** Longest edge of the list/card version generated next to every photo. */
export const THUMB_WIDTH = 800;
const thumbKey = (key: string) => `${key}.thumb.webp`;

let s3: S3Client | undefined;
const client = () => (s3 ??= new S3Client({
  region: process.env.S3_REGION ?? "auto",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: Boolean(process.env.S3_ENDPOINT),
  credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
    ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined,
}));

async function put(key: string, buf: Buffer, mime: string) {
  if (BUCKET) { await client().send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: buf, ContentType: mime })); return; }
  const p = safePath(key);
  await mkdir(/*turbopackIgnore: true*/ path.dirname(p), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ p, buf);
}

/** Streams a stored file without loading it into memory. Throws if the key does not exist. */
export async function openStored(key: string): Promise<{ body: ReadableStream<Uint8Array>; size?: number }> {
  if (BUCKET) {
    const r = await client().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    if (!r.Body) throw new Error("empty object");
    return { body: r.Body.transformToWebStream(), size: r.ContentLength };
  }
  const p = safePath(key);
  const { size } = await stat(/*turbopackIgnore: true*/ p);
  return { body: Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ p)) as ReadableStream<Uint8Array>, size };
}

/** The card/list version of a photo, or the original for photos stored before thumbnails existed. */
export async function openPhoto(key: string, thumb: boolean) {
  if (thumb) { try { return await openStored(thumbKey(key)); } catch { /* no thumbnail yet: serve the original */ } }
  return openStored(key);
}

async function makeThumb(buf: Buffer): Promise<Buffer | null> {
  try {
    const { default: sharp } = await import("sharp");
    return await sharp(buf).rotate().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  } catch { return null; } // a missing thumbnail must never fail an upload
}

/** Identify by magic bytes — never trust the client-supplied MIME type or filename. */
export function sniff(b: Buffer): { mime: string; ext: string } | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}
const safePath = (key: string) => {
  const p = path.resolve(/*turbopackIgnore: true*/ ROOT, key);
  if (!p.startsWith(ROOT + path.sep)) throw new Error("bad storage key");
  return p;
};

export async function storeImage(buf: Buffer, companyId: string, projectId: string, folder?: "attendance") {
  const t = sniff(buf);
  if (!t) throw new UserError("Only JPEG, PNG or WebP photos are supported.");
  if (buf.length > MAX_PHOTO) throw new UserError("Each photo must be under 10 MB.");
  const key = `${companyId}/${projectId}/${folder ? `${folder}/` : ""}${randomUUID()}.${t.ext}`;
  await put(key, buf, t.mime);
  const thumb = await makeThumb(buf);
  if (thumb) await put(thumbKey(key), thumb, "image/webp").catch(() => {});
  return { key, mime: t.mime, size: buf.length };
}

export async function storeFiles(list: File[], companyId: string, projectId: string) {
  if (list.length > MAX_PHOTOS) throw new UserError(`You can add up to ${MAX_PHOTOS} photos at a time.`);
  const out = [];
  for (const f of list) {
    if (f.size > MAX_PHOTO) throw new UserError("Each photo must be under 10 MB."); // before buffering it
    out.push(await storeImage(Buffer.from(await f.arrayBuffer()), companyId, projectId));
  }
  return out;
}

// ── Documents (drawings, contracts, invoices …) ────────────────
export const MAX_DOC = 25 * 1024 * 1024;
const DOC_EXT: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
/** Type is decided by content (magic bytes) and a whitelisted extension, never by the browser-supplied MIME. */
export function sniffDoc(buf: Buffer, filename: string): { ext: string; mime: string } | null {
  const ext = (filename.split(".").pop() ?? "").toLowerCase();
  if (buf.length < 12) return null;
  if (buf.subarray(0, 5).toString() === "%PDF-") return ext === "pdf" ? { ext, mime: DOC_EXT.pdf } : { ext: "pdf", mime: DOC_EXT.pdf };
  const img = sniff(buf);
  if (img) return { ext: img.ext, mime: img.mime };
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04 && ["docx", "xlsx", "pptx"].includes(ext)) return { ext, mime: DOC_EXT[ext] };
  return null;
}
export const cleanName = (n: string) => n.replace(/[/\\]/g, "_").replace(/[^\w.\- ()]+/g, "_").slice(-120) || "document";
export async function storeDocument(file: File, companyId: string, projectId: string) {
  if (file.size > MAX_DOC) throw new UserError("Files must be under 25 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  const t = sniffDoc(buf, file.name);
  if (!t) throw new UserError("Unsupported file. Upload a PDF, image (PNG/JPG/WebP), Word, Excel or PowerPoint file.");
  const key = `${companyId}/${projectId}/docs/${randomUUID()}.${t.ext}`;
  await put(key, buf, t.mime);
  return { key, mime: t.mime, size: buf.length, filename: cleanName(file.name) };
}
export async function removeFiles(keys: string[]) {
  const one = async (k: string) => {
    if (BUCKET) { await client().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: k })); return; }
    await unlink(/*turbopackIgnore: true*/ safePath(k));
  };
  // Thumbnails sit next to photos; documents have none, so a failed delete of a missing one is expected.
  await Promise.all(keys.flatMap((k) => [one(k).catch(() => {}), one(thumbKey(k)).catch(() => {})]));
}
