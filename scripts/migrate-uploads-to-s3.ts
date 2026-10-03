/**
 * One-off: copy everything under UPLOAD_DIR into the S3 bucket (same keys) and create thumbnails for photos.
 * Safe to re-run; it overwrites objects with identical content.
 *
 *   npm run storage:migrate            # uses S3_* variables from .env
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";

const bucket = process.env.S3_BUCKET;
if (!bucket) { console.error("Set S3_BUCKET (and the other S3_* variables) first."); process.exit(1); }
const root = path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
const s3 = new S3Client({
  region: process.env.S3_REGION ?? "auto",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: Boolean(process.env.S3_ENDPOINT),
  credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
    ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } : undefined,
});
const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };

async function* walk(dir: string): AsyncGenerator<string> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p); else yield p;
  }
}

let files = 0, thumbs = 0;
for await (const file of walk(root)) {
  const key = path.relative(root, file).split(path.sep).join("/");
  const ext = key.split(".").pop()!.toLowerCase();
  const body = await readFile(file);
  await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: MIME[ext] ?? "application/octet-stream" }));
  files++;
  if (!key.includes("/docs/") && ["jpg", "jpeg", "png", "webp"].includes(ext)) {
    const thumb = await sharp(body).rotate().resize({ width: 800, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer().catch(() => null);
    if (thumb) { await s3.send(new PutObjectCommand({ Bucket: bucket, Key: `${key}.thumb.webp`, Body: thumb, ContentType: "image/webp" })); thumbs++; }
  }
  if (files % 50 === 0) console.log(`…${files} files`);
}
console.log(`Done: ${files} files copied, ${thumbs} thumbnails created.`);
