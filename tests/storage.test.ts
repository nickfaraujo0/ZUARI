import { describe, expect, it } from "vitest";
import { cleanName, sniff, sniffDoc } from "@/lib/storage";

const pad = (...b: number[]) => Buffer.from([...b, ...new Array(16).fill(0)]);
const JPEG = pad(0xff, 0xd8, 0xff, 0xe0);
const PNG = pad(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(8)]);
const PDF = Buffer.from("%PDF-1.7\n" + "x".repeat(20));
const ZIP = pad(0x50, 0x4b, 0x03, 0x04);

describe("sniff: file type comes from the bytes, never the client", () => {
  it("recognises JPEG, PNG and WebP", () => {
    expect(sniff(JPEG)?.mime).toBe("image/jpeg");
    expect(sniff(PNG)?.mime).toBe("image/png");
    expect(sniff(WEBP)?.mime).toBe("image/webp");
  });
  it("rejects scripts, HTML and SVG renamed to .jpg", () => {
    expect(sniff(Buffer.from("<script>alert(1)</script>".padEnd(30)))).toBeNull();
    expect(sniff(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
  });
  it("rejects files too short to identify", () => expect(sniff(Buffer.from([0xff, 0xd8, 0xff]))).toBeNull());
});

describe("sniffDoc: whitelist of document types", () => {
  it("accepts a PDF whatever it is called", () => expect(sniffDoc(PDF, "drawing.exe")).toMatchObject({ ext: "pdf", mime: "application/pdf" }));
  it("accepts Office files only with the matching extension", () => {
    expect(sniffDoc(ZIP, "boq.xlsx")?.ext).toBe("xlsx");
    expect(sniffDoc(ZIP, "archive.zip")).toBeNull();
    expect(sniffDoc(ZIP, "boq.exe")).toBeNull();
  });
  it("rejects unknown content", () => expect(sniffDoc(Buffer.from("MZ executable bytes here"), "setup.pdf")).toBeNull());
});

describe("cleanName", () => {
  it("strips path separators and odd characters", () => {
    expect(cleanName("../../etc/passwd")).not.toContain("/");
    expect(cleanName("a\\b:c*d?.pdf")).toBe("a_b_c_d_.pdf");
  });
  it("never returns an empty name and caps the length", () => {
    expect(cleanName("")).toBe("document");
    expect(cleanName("x".repeat(500)).length).toBeLessThanOrEqual(120);
  });
});
