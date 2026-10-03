// Change orders, RFIs and the Tally purchase/ledger exports.
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3100", PW = "zuari-demo-2026";
const results = [];
const step = async (name, fn) => { try { await fn(); results.push(1); console.log("✓", name); } catch (e) { results.push(0); console.log("✗", name, "\n   ", String(e.message).split("\n").slice(0, 5).join("\n    ")); } };
const see = (p, t, ms = 10000) => p.getByText(t).locator("visible=true").first().waitFor({ timeout: ms });
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const d = await ctx.newPage();
const stamp = Date.now().toString().slice(-6), coTitle = `E2E upgrade ${stamp}`, rfiSubject = `E2E beam query ${stamp}`;
await d.goto(`${BASE}/login`); await d.fill("[name=email]", "nick.araujo@coastalindia.demo"); await d.fill("[name=password]", PW); await d.click('button:has-text("Sign in")'); await d.waitForURL(/dashboard/);

let coUrl;
await step("Change order: raise, then it is pending", async () => {
  await d.goto(`${BASE}/change-orders`);
  await d.locator('select[name=projectId]').selectOption({ index: 1 });
  await d.fill('input[name=title]', coTitle); await d.fill('input[name=amount]', "250000"); await d.fill('input[name=daysImpact]', "4");
  await d.click('button:has-text("Submit for approval")');
  await d.waitForURL(/\/change-orders\/.+/); coUrl = d.url();
  await see(d, "Pending"); await see(d, coTitle);
});
await step("Change order: rejecting needs a reason", async () => {
  await d.click('button:has-text("Reject")');
  await see(d, "Say why it is being rejected");
});
await step("Change order: approve adds to the project budget", async () => {
  await d.goto(coUrl);
  await d.click('button:has-text("Approve")');
  // the decide form unmounts once decided, so the outcome shows as the Decision panel rather than a toast
  await see(d, "Approved by"); await see(d, "was applied to the project budget");
  const list = await d.request.get(`${BASE}/api/export/change-orders`); const csv = await list.text();
  if (!csv.includes(coTitle) || !csv.includes("APPROVED")) throw new Error("export missing the approved order");
});
await step("Change order: cannot be decided twice", async () => {
  await d.goto(coUrl);
  if ((await d.locator('button:has-text("Approve")').count()) > 0) throw new Error("decision buttons still shown after approval");
});

let rfiUrl;
await step("RFI: raise it", async () => {
  await d.goto(`${BASE}/rfis`);
  await d.locator('select[name=projectId]').selectOption({ index: 1 });
  await d.fill('input[name=subject]', rfiSubject); await d.fill('textarea[name=question]', "Confirm beam depth at gridline C before shuttering."); await d.fill('input[name=directedTo]', "Structural consultant");
  await d.check('input[name=costImpact]');
  await d.click('button:has-text("Raise RFI")');
  await d.waitForURL(/\/rfis\/.+/); rfiUrl = d.url(); await see(d, rfiSubject); await see(d, "May affect cost");
});
await step("RFI: answer, close, reopen", async () => {
  await d.fill('textarea[name=answer]', "Use 450 mm depth, per revised drawing S-12.");
  await d.click('button:has-text("Save answer")'); await see(d, "Answer recorded");
  await d.reload(); await see(d, "Use 450 mm depth");
  await d.click('button:has-text("Close RFI")'); await d.locator('button:has-text("Reopen")').waitFor({ timeout: 10000 });
  await d.click('button:has-text("Reopen")'); await d.locator('button:has-text("Close RFI")').waitFor({ timeout: 10000 });
});
await step("Tally: ledgers XML lists parties and fixed ledgers", async () => {
  const r = await d.request.get(`${BASE}/api/export/tally-ledgers`); const x = await r.text();
  for (const s of ["<REPORTNAME>All Masters", "Works Contract Expenses", "TDS Payable", "Sundry Creditors", "PARTYGSTIN"]) if (!x.includes(s)) throw new Error(`missing ${s}`);
});
await step("Tally: purchase/journal vouchers balance (debits = credits)", async () => {
  const to = new Date().toISOString().slice(0, 10);
  const r = await d.request.get(`${BASE}/api/export/tally-purchases?from=2020-01-01&to=${to}`); const x = await r.text();
  if (!x.includes("<REPORTNAME>Vouchers")) throw new Error("not a vouchers file");
  const vouchers = x.split("<VOUCHER ").slice(1);
  if (!vouchers.length) throw new Error("no vouchers produced (seed has approved supplier invoices / certified bills?)");
  for (const v of vouchers) { const sum = [...v.matchAll(/<AMOUNT>(-?[\d.]+)<\/AMOUNT>/g)].reduce((s, m) => s + Number(m[1]), 0); if (Math.abs(sum) > 0.011) throw new Error(`unbalanced voucher, sum=${sum}`); }
  console.log(`   ${vouchers.length} vouchers, all balanced`);
});
await step("Permissions: a site role cannot open change orders or RFIs", async () => {
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } }); const s = await c2.newPage();
  await s.goto(`${BASE}/login`); await s.fill("[name=email]", "carlos.fernandes@coastalindia.demo"); await s.fill("[name=password]", PW); await s.click('button:has-text("Sign in")'); await s.waitForURL(/site/);
  for (const path of ["/change-orders", "/rfis"]) { await s.goto(BASE + path); if (!/\/site/.test(s.url())) throw new Error(`${path} reachable by site role: ${s.url()}`); }
  await c2.close();
});
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`); await browser.close(); process.exit(results.every(Boolean) ? 0 : 1);
