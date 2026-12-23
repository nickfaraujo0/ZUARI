import { describe, expect, it } from "vitest";
import { hasPhoneLayout, isPhoneUA, prefersPhone } from "@/lib/device";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const ANDROID_TABLET = "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";

describe("device layout", () => {
  it("treats phones as phones and tablets/computers as desktop", () => {
    expect(isPhoneUA(IPHONE)).toBe(true);
    expect(isPhoneUA(ANDROID)).toBe(true);
    expect(isPhoneUA(ANDROID_TABLET)).toBe(false);
    expect(isPhoneUA(IPAD)).toBe(false);
    expect(isPhoneUA(MAC)).toBe(false);
  });
  it("respects a choice made by hand", () => {
    expect(prefersPhone(IPHONE, undefined, "DIRECTOR")).toBe(true);
    expect(prefersPhone(IPHONE, "desktop", "DIRECTOR")).toBe(false);
    expect(prefersPhone(MAC, "phone", "PROJECT_MANAGER")).toBe(true);
    expect(prefersPhone(MAC, undefined, "PROJECT_MANAGER")).toBe(false);
  });
  it("keeps accountants on the desktop", () => {
    expect(hasPhoneLayout("ACCOUNTANT")).toBe(false);
    expect(prefersPhone(IPHONE, "phone", "ACCOUNTANT")).toBe(false);
  });
});
