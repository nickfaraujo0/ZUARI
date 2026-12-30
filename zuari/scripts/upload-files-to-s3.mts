// Copies every file under UPLOAD_DIR into an S3-compatible bucket (e.g. Supabase Storage), keeping the same keys,
// so the app finds them once S3_* is switched on. Safe to re-run: files already in the bucket are skipped.
// Usage: S3_BUCKET=… S3_ENDPOINT=… S3_REGION=… S3_ACCESS_KEY_ID=… S3_SECRET_ACCESS_KEY=… npx tsx scripts/upload-files-to-s3.mts
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const ROOT = path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
const { S3_BUCKET: Bucket, S3_ENDPOINT, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
if (!Bucket || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) { console.error("Set S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY."); process.exit(1); }
const s3 = new S3Client({ region: S3_REGION ?? "auto", endpoint: S3_ENDPOINT || undefined, forcePathStyle: Boolean(S3_ENDPOINT), credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY } });
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf", ".heic": "image/heic" };

async function* walk(dir: string): AsyncGenerator<string> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p); else if (e.isFile() && !e.name.startsWith(".")) yield p;
  }
}

let sent = 0, skipped = 0;
for await (const file of walk(ROOT)) {
  const Key = path.relative(ROOT, file).split(path.sep).join("/");
  try { await s3.send(new HeadObjectCommand({ Bucket, Key })); skipped++; continue; } catch { /* not there yet */ }
  await s3.send(new PutObjectCommand({ Bucket, Key, Body: await readFile(file), ContentType: TYPES[path.extname(Key).toLowerCase()] ?? "application/octet-stream" }));
  if (++sent % 50 === 0) console.log(`  ${sent} uploaded…`);
}
console.log(`Files: ${sent} uploaded, ${skipped} already there.`);
