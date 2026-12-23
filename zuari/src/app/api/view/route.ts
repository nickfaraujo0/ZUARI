import { NextResponse } from "next/server";
import { VIEW_COOKIE } from "@/lib/device";

// Switch between the phone layout and the full dashboard, and remember the choice on this device for a year.
export function GET(req: Request) {
  const to = new URL(req.url).searchParams.get("to") === "desktop" ? "desktop" : "phone";
  const res = NextResponse.redirect(new URL(to === "desktop" ? "/dashboard" : "/site", req.url), 303);
  res.cookies.set(VIEW_COOKIE, to, { path: "/", maxAge: 365 * 86400, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" && !process.env.AUTH_INSECURE_COOKIES });
  return res;
}
