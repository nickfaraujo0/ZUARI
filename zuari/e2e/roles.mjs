// Custom role/permission editor: create a role, see its effect on a real page gate, assign/unassign, delete.
import { chromium } from "playwright";
import { isNotFound } from "./lib.mjs";
const BASE = process.env.BASE ?? "http://localhost:3100", PW = "zuari-demo-2026";
const results = [];
const step = async (name, fn) => { try { await fn(); results.push(1); console.log("✓", name); } catch (e) { results.push(0); console.log("✗", name, "\n   ", String(e.message).split("\n").slice(0, 5).join("\n    ")); } };
const see = (p, t, ms = 10000) => p.getByText(t).locator("visible=true").first().waitFor({ timeout: ms });
const gone = async (p, t) => { if ((await p.getByText(t).locator("visible=true").count()) > 0) throw new Error(`still visible: ${t}`); };

const browser = await chromium.launch({ channel: "chrome" });
const mk = async () => { const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); return c.newPage(); };
const login = async (p, email) => { await p.goto(`${BASE}/login`); await p.fill("[name=email]", email); await p.fill("[name=password]", PW); await p.click('button:has-text("Sign in")'); await p.waitForURL(/dashboard/); };

const d = await mk(), priya = await mk();

let roleUrl;
await step("Seeded example role is visible with its capabilities", async () => {
  await login(d, "nick.araujo@coastalindia.demo");
  await d.goto(`${BASE}/settings/roles`);
  await see(d, "Regional Approver");
  await d.click('a:has-text("Regional Approver")');
  await d.waitForURL(/\/settings\/roles\/.+/);
  roleUrl = d.url();
  await see(d, "Approve purchase orders");
  if (!(await d.locator('input[name="perm_approve_purchase_orders"]').isChecked())) throw new Error("expected approve_purchase_orders checked");
  if (await d.locator('input[name="perm_certify_bills"]').isChecked()) throw new Error("certify_bills should not be granted");
});

let restrictedUrl, roleName;
await step("Director builds a Project Manager variant without team access", async () => {
  await d.goto(`${BASE}/settings/roles/new`);
  await d.selectOption('select[name="baseRole"]', "PROJECT_MANAGER");
  if (!(await d.locator('input[name="perm_add_team_members"]').isChecked())) throw new Error("expected PM default to include add_team_members before editing");
  roleName = "Restricted PM e2e " + Date.now().toString(36);
  await d.fill('input[name="name"]', roleName);
  await d.click('input[name="perm_add_team_members"]'); // uncheck it
  await d.click('button:has-text("Create role")');
  await d.waitForURL(/\/settings\/roles$/);
  await see(d, roleName);
  await d.click(`a:has-text("${roleName}")`);
  await d.waitForURL(/\/settings\/roles\/.+/);
  restrictedUrl = d.url();
  if (await d.locator('input[name="perm_add_team_members"]').isChecked()) throw new Error("add_team_members should be off");
  if (!(await d.locator('input[name="perm_manage_operations"]').isChecked())) throw new Error("manage_operations should stay on");
});

await step("Assigning it to a real PM takes the Team page away and keeps operations", async () => {
  await d.goto(`${BASE}/team`);
  const row = d.locator("li", { hasText: "Priya Naik" });
  await row.locator("summary", { hasText: "Manage" }).click();
  await row.locator("select").first().selectOption({ label: roleName });
  await see(d, `now has the "${roleName}" role`);

  await login(priya, "priya.naik@coastalindia.demo");
  const r1 = await priya.goto(`${BASE}/team`);
  if (!(await isNotFound(priya, r1))) throw new Error(`expected 404 on /team, got ${r1.status()}`);
  const r2 = await priya.goto(`${BASE}/workforce`);
  if (r2.status() !== 200) throw new Error(`expected workforce to still be reachable, got ${r2.status()}`);
  await see(priya, "Workforce");
  const nav = await priya.locator("aside").innerText();
  if (nav.includes("Team")) throw new Error("Team link should be hidden from nav");
});

await step("Revert Priya to standard Project Manager and clean up the role", async () => {
  await d.goto(`${BASE}/team`);
  const row = d.locator("li", { hasText: "Priya Naik" });
  await row.locator("summary", { hasText: "Manage" }).click();
  await row.locator("select").first().selectOption({ label: "Standard Project Manager" });
  await see(d, "back to standard permissions");

  const back = await priya.goto(`${BASE}/team`);
  if (back.status() !== 200) throw new Error(`expected /team back, got ${back.status()}`);

  // A role still assigned can't be deleted; after clearing it, it can.
  await d.goto(restrictedUrl);
  await d.reload(); if ((await d.locator('button:has-text("Delete role")').count()) === 0) throw new Error("delete button should now be visible — role should be unused"); d.once("dialog", (x) => x.accept()); await d.click('button:has-text("Delete role")'); await d.waitForURL(/\/settings\/roles$/);
  await gone(d, roleName);
});

await step("Another company can't reach this role", async () => {
  const other = await mk();
  await login(other, "meera.kamat@konkanbuilders.demo");
  const r = await other.goto(roleUrl);
  if (!(await isNotFound(other, r))) throw new Error(`expected 404 for another tenant, got ${r.status()}`);
  await other.close();
});

console.log(`\n${results.reduce((a, b) => a + b, 0)}/${results.length} steps passed`);
await browser.close();
if (results.includes(0)) process.exit(1);
