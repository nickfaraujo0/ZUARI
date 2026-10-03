import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CreateBucketCommand, S3Client } from "@aws-sdk/client-s3";

// Runs only when an S3-compatible endpoint is available, e.g.
//   npx s3rver -d /tmp/s3 -a 127.0.0.1 -p 4569 --silent &      (in-process mock; or MinIO / a real test bucket)
//   S3_TEST_ENDPOINT=http://127.0.0.1:4569 S3_ACCESS_KEY_ID=S3RVER S3_SECRET_ACCESS_KEY=S3RVER npm test
const endpoint = process.env.S3_TEST_ENDPOINT;
const bucket = `zuari-test-${Date.now()}`;

describe.skipIf(!endpoint)("storage on an S3-compatible bucket", () => {
  let storage: typeof import("@/lib/storage");
  beforeAll(async () => {
    process.env.S3_BUCKET = bucket; process.env.S3_ENDPOINT = endpoint; process.env.S3_REGION = "us-east-1";
    await new S3Client({ region: "us-east-1", endpoint, forcePathStyle: true, credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! } }).send(new CreateBucketCommand({ Bucket: bucket }));
    storage = await import("@/lib/storage"); // after the env is set: the driver is chosen at import
  });
  afterAll(() => { delete process.env.S3_BUCKET; delete process.env.S3_ENDPOINT; });

  const read = async (body: ReadableStream<Uint8Array>) => Buffer.from(await new Response(body).arrayBuffer());

  it("uses the s3 driver", () => expect(storage.storageDriver).toBe("s3"));

  it("stores a photo and a thumbnail, and streams both back", async () => {
    const { default: sharp } = await import("sharp");
    const jpg = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#456" } }).jpeg().toBuffer();
    const { key, mime } = await storage.storeImage(jpg, "co1", "pr1");
    expect(mime).toBe("image/jpeg");
    expect(key).toMatch(/^co1\/pr1\/.+\.jpg$/);

    const full = await storage.openPhoto(key, false);
    expect((await read(full.body)).equals(jpg)).toBe(true);

    const thumb = await storage.openPhoto(key, true);
    const meta = await sharp(await read(thumb.body)).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(storage.THUMB_WIDTH);
  });

  it("falls back to the original when a photo has no thumbnail", async () => {
    const f = await storage.storeDocument(new File([Buffer.from("%PDF-1.7\n" + "x".repeat(30))], "a.pdf"), "co1", "pr1");
    expect((await read((await storage.openPhoto(f.key, true)).body)).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("deletes the file and its thumbnail", async () => {
    const { default: sharp } = await import("sharp");
    const { key } = await storage.storeImage(await sharp({ create: { width: 100, height: 100, channels: 3, background: "#fff" } }).png().toBuffer(), "co1", "pr1");
    await storage.removeFiles([key]);
    await expect(storage.openStored(key)).rejects.toThrow();
    await expect(storage.openStored(`${key}.thumb.webp`)).rejects.toThrow();
  });

  it("rejects a non-image renamed .jpg before storing anything", async () => {
    await expect(storage.storeImage(Buffer.from("<html>not an image at all</html>"), "co1", "pr1")).rejects.toThrow(/JPEG, PNG or WebP/);
  });
});
