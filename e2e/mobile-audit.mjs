// Mobile audit for ZUARI Site: horizontal overflow, small tap targets, <16px inputs (iOS zoom), console errors. Usage: node e2e/mobile-audit.mjs [shotsDir]
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100", SHOTS = process.argv[2];
const PATHS = ["/site", "/site/tasks", "/site/progress", "/site/more", "/site/add-progress", "/site/report-issue", "/site/site-update", "/site/attendance", "/site/materials", "/site/inventory", "/site/inspections", "/site/safety", "/site/drawings", "/site/delay", "/site/notifications", "/site/profile"];
const browser = await chromium.launch({ channel: "chrome" });
let issues = 0;
for (const [w, h] of [[390, 844], [360, 740]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${BASE}/login`); await p.fill("[name=email]", "carlos.fernandes@coastalindia.demo"); await p.fill("[name=password]", "zuari-demo-2026"); await p.click('button:has-text("Sign in")'); await p.waitForURL(/site/);
  // add a task detail and drawing detail
  const extra = [];
  for (const [list, re] of [["/site/tasks", /\/site\/tasks\/[\w-]+/], ["/site/drawings", /\/site\/drawings\/[\w-]+/], ["/site/inspections", /\/site\/inspections\/[\w-]+/]]) {
    await p.goto(BASE + list); const href = await p.locator("a").evaluateAll((as, s) => as.map((a) => a.getAttribute("href")).find((x) => x && new RegExp(s).test(x)), re.source).catch(() => null); if (href) extra.push(href);
  }
  for (const path of [...PATHS, ...extra]) {
    await p.goto(BASE + path, { waitUntil: "load" }); await p.waitForTimeout(400);
    const r = await p.evaluate(() => {
      const vw = document.documentElement.clientWidth, out = [];
      const over = document.documentElement.scrollWidth - vw;
      const vis = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
      const label = (e) => (e.getAttribute("aria-label") || e.innerText || e.getAttribute("name") || e.tagName).trim().replace(/\s+/g, " ").slice(0, 28);
      document.querySelectorAll("a[href],button,select,input:not([type=hidden]),textarea,summary,[role=button]").forEach((e) => {
        if (!vis(e) || e.closest("[aria-hidden=true]")) return; const b = e.getBoundingClientRect();
        if (e.tagName === "INPUT" && ["checkbox", "radio", "file"].includes(e.type)) { const l = e.closest("label"); if (l) { const lb = l.getBoundingClientRect(); if (lb.height >= 44) return; } }
        if (b.height < 40 || b.width < 40) out.push(`tap ${Math.round(b.width)}x${Math.round(b.height)} ${e.tagName.toLowerCase()} "${label(e)}"`);
        if (/INPUT|SELECT|TEXTAREA/.test(e.tagName) && !["checkbox", "radio", "file", "range"].includes(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(`font ${getComputedStyle(e).fontSize} ${e.tagName.toLowerCase()} "${label(e)}"`);
      });
      const wide = [...document.querySelectorAll("body *")].filter((e) => vis(e) && e.getBoundingClientRect().right > vw + 1 && !e.closest("[class*=overflow-x]") && !e.closest("nav")).slice(0, 3).map((e) => `wide ${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`);
      return { over, out, wide };
    });
    const bad = r.over > 0 || r.out.length || errs.length;
    if (bad) { issues++; console.log(`\n[${w}] ${path}${r.over > 0 ? `  OVERFLOW +${r.over}px` : ""}`); [...new Set(r.out)].slice(0, 8).forEach((l) => console.log("   ", l)); r.wide.forEach((l) => console.log("   ", l)); errs.splice(0).forEach((e) => console.log("    error:", e)); }
    if (SHOTS && w === 390) await p.screenshot({ path: `${SHOTS}/${path.replace(/\W+/g, "_")}.png` });
  }
  await ctx.close();
}
console.log(`\n${issues} page/size combos with findings`); await browser.close();
