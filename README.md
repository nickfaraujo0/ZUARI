# ZUARI — Build. Manage. Deliver.

Multi-company construction management platform with two purpose-built interfaces on one backend:

- **Command Center** (`/dashboard`, `/projects/*`) — desktop management for Directors and Project Managers.
- **ZUARI Site** (`/site/*`) — mobile-first, photo-first capture for Site Supervisors (installable PWA).

## Modules

| Area | What it does |
|---|---|
| Projects | Dashboard, per-project workspace (overview, timeline, tasks, site, photos, issues, team, documents), portfolio **Timeline**, **Calendar** and **Map** |
| Workforce | Workers, trades and rates; daily attendance from desktop or ZUARI Site; contractors linked to workers and logins |
| Materials | Catalogue and per-project stock ledger (received − used ± adjustments), low-stock alerts, material requests from site |
| Procurement | Suppliers and purchase orders: draft → Director approves → ordered → delivery received (books stock) |
| Finance | Budget per project and category, expenses (accountant records → Director approves → paid), payments, cost overview (spent / committed / remaining) |
| Documents | Drawings, contracts, BOQs, invoices, certificates with **version history** and audience control (managers / project team / external) |
| Insights | **Analytics** (schedule performance, throughput, spend) and auto-assembled printable **Daily Site Report** |
| Evidence | Photos and issues carry **block / floor / area**, filterable in the gallery |
| Company | **Settings**: company profile, default phase template, escalation thresholds, Tally bank ledger, **custom roles** |
| Quality | **Inspections** with reusable checklists; failed items raise **snags**; re-inspection resolves them; a task with inspections can't be Verified until its latest inspection passes |
| Safety | Incidents, near misses, hazards, toolbox talks (with attendees), days-without-incident, PPE checks |
| Drawings | **Pin issues on a drawing** (desktop and phone); pins are tied to the drawing version |
| Weather & delays | Rain outlook per project (Open-Meteo), weather-sensitive tasks flagged, **delay log** by cause with rain days offered from records |
| Measurement | Tasks measured by **quantity** (e.g. m³): progress and status follow the quantity done |
| Photos | Same-location **compare** slider and time-lapse; **client portal** (no-login link showing only photos you mark Share; revocable) |
| Handover | Warranty / defect-liability tracker (expiry alerts) and a printable **Project Passport** |
| Contractor bills | RA bills: measured items, retention / TDS / GST, cumulative quantities; Director certifies; finance turns it into an expense |
| Inventory | **Warehouses and site stock** for tools, equipment and scaffolding: receive, **transfer between warehouses and sites** (dated, with vehicle and driver, printable challan), write-off, stock counts; live stock at every location, dated history per item and per location, "Equipment on site" on each project |
| Data | Excel-compatible **CSV export**, CSV **import** (workers, materials, suppliers, contractors), **Tally** payment-voucher XML |
| Automation | **Escalation rules**, email **digests**, **web push**, **WhatsApp** (send reports/alerts, receive photos and issues), cron endpoints |
| Intelligence | **Ask ZUARI** (AI answers with citations over your permitted data), explained project health, weekly summary |
| Languages | ZUARI Site in English, Hindi, Marathi and Konkani (core screens) |

## Roles

| Role | Interface | Scope |
|---|---|---|
| Director | Command Center | Whole company; approves purchase orders and expenses |
| Project Manager | Command Center | Assigned projects: tasks, people, materials, procurement, documents |
| Accountant | Command Center (finance) | Whole company, read-only on operations; budgets, expenses, payments |
| Site Engineer | ZUARI Site | Member projects, all work; verifies tasks, uploads drawings |
| Site Supervisor | ZUARI Site | Only tasks assigned to them; attendance, stock, capture |
| Contractor | ZUARI Site | External: only assigned tasks and their own photos; only documents shared with contractors |

## Run it

```bash
npm install
npm run db:up        # Postgres 16 in Docker on port 5434 (container: zuari-postgres)
npx prisma migrate deploy
npm run db:seed      # demo company, 3 projects, photos, issues, activity
npm run dev          # http://localhost:3100
```

Copy `.env.example` to `.env` first (set `AUTH_SECRET` with `openssl rand -hex 32`).

### Demo sign-ins — password `zuari-demo-2026`

| Role | Email | Lands on |
|---|---|---|
| Director | nick.araujo@coastalindia.demo | Command Center |
| Project Manager | priya.naik@coastalindia.demo | Command Center |
| Site Supervisor | carlos.fernandes@coastalindia.demo | ZUARI Site (open on a phone or a narrow window) |
| Accountant | maria.gomes@coastalindia.demo | Finance views |
| Site Engineer | vikram.shetty@coastalindia.demo | ZUARI Site, sees all work |
| Contractor | suresh.fernandes@coastalindia.demo | ZUARI Site, own tasks only |
| Second tenant | meera.kamat@konkanbuilders.demo | Isolated company |

Seed photos are generated, stylised construction-stage images (watermarked "ZUARI DEMO IMAGE"), not real site photography.
Re-running `npm run db:seed` resets only the demo companies.

## Configuration for outside services

Everything works locally without these; each feature switches on when its variables are set (see `.env.example`).

| Feature | Variables | Notes |
|---|---|---|
| Email (reset links, digests, summaries) | `RESEND_API_KEY`, `MAIL_FROM`, `APP_URL` | Without them emails are printed to the server log |
| Web push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `npx web-push generate-vapid-keys`; browsers require HTTPS (localhost is exempt) |
| WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | Point Meta's webhook at `/api/whatsapp/webhook`. Users are matched by the phone number in their profile. Free-form messages only deliver inside WhatsApp's 24-hour window; outside it Meta requires approved templates |
| Ask ZUARI | `ANTHROPIC_API_KEY` (optional `ASK_MODEL`) | Only the asking user's permitted data is sent. Without a key you get the deterministic health explanations |
| Scheduled jobs | `CRON_SECRET` | `POST /api/cron/<escalate, digest-daily, digest-weekly or weekly-summary>` with `Authorization: Bearer $CRON_SECRET` (e.g. hourly / 08:00 daily / Monday 08:00) |
| Weather | none (Open-Meteo, no key) | Override with `WEATHER_API_BASE` |

## Tests

tier1/tier2 use local stand-ins for weather, WhatsApp, the AI service and push, so start the server with `WEATHER_API_BASE=http://localhost:3199 WHATSAPP_TOKEN=test-token WHATSAPP_PHONE_ID=555 WHATSAPP_GRAPH_URL=http://localhost:3198 ANTHROPIC_API_KEY=test-key ANTHROPIC_API_URL=http://localhost:3197 NODE_TLS_REJECT_UNAUTHORIZED=0`. With the server running (`npm run dev`; use `npm run build && npm start` for the offline-shell test, and `SERVER_LOG=<file>` pointing at the server's log for the password-reset test), using system Chrome via Playwright:

```bash
node e2e/workflow.mjs   # office → site → office acceptance flow + tenant isolation + role scoping
node e2e/extras.mjs     # profile, password change/reset, lockout, admin reset/deactivate, comments, edit project, offline outbox
node e2e/offline-shell.mjs  # service worker: Site opens and works with no network (needs `npm run build && npm start`)
node e2e/modules.mjs    # settings, roles, workforce, materials → procurement → finance, documents, location filters, tenant isolation
node e2e/tier1.mjs      # inspections + verify gate, pins, safety, weather/delays, quantity, compare, client portal, handover
node e2e/tier2.mjs      # bills, exports/imports/Tally, escalations, digests, push, WhatsApp, Ask ZUARI, languages
node e2e/inventory.mjs # warehouses, dated transfers, challan, no double-spend under concurrency, exports, access
node e2e/roles.mjs     # custom roles: create, edit, assign, page gates react live, tenant isolation, delete
node e2e/mobile-audit.mjs [shotsDir] # every ZUARI Site page at 390/360px: overflow, tap targets, input zoom
node e2e/smoke.mjs      # loads every page as every role; checks status codes, console errors and expected denials
```

## Architecture

- Next.js 16 (App Router) · TypeScript · Tailwind v4 · Prisma 6 · PostgreSQL. No external auth or storage service is required.
- **Auth:** bcrypt password hashes, signed JWT in an httpOnly cookie. The user row is re-read on every request, so role changes and deactivation take effect immediately.
- **Authorization is server-side, in one place** (`src/lib/access.ts`): `projectScope`, `taskScope`, `issueScope` inject tenant + membership filters into every query. Directors see the whole company; managers and supervisors see member projects; supervisors see only tasks assigned to them. Every server action re-checks role and project access; pages 404 rather than reveal other tenants' data.
- **Tenancy:** every company-owned table has a `companyId` foreign key to `Company` (cascade).
- **Photos:** validated by magic bytes (JPEG/PNG/WebP, ≤10 MB, ≤8 per submission), compressed client-side to ≤1600 px, stored under `uploads/<company>/<project>/`, and served only through `/api/photos/[id]`, which checks tenant and project access. Swap `src/lib/storage.ts` for S3/Supabase Storage to go to the cloud.
- **Progress model:** task status ↔ progress rules live in `src/lib/task.ts`; phase progress = mean of its tasks; project progress = mean of phases (`recomputeProgress` in `src/lib/services.ts`).
- **Evidence chain:** Project → Task → ProgressUpdate → ProgressPhoto → User + timestamp.
- Times are India Standard Time throughout.

- **Offline outbox:** on ZUARI Site, submitting without signal saves the update (photos included) in the phone's IndexedDB and uploads it automatically when the connection returns; a status pill shows waiting/failed items. Every submission carries a client-generated id, so a retry after a lost response never creates a duplicate.
- **Account security:** repeated wrong passwords are throttled per account and address (see Known limits); changing or resetting a password (or deactivating a user) signs out all their other sessions.

- **Offline app shell:** a service worker (`public/sw.js`, production builds only) pre-caches the core ZUARI Site screens after sign-in, so Home, Tasks, Add Progress, Report Issue and Site Update open and work with no signal; pages you haven't opened yet show a clear "You are offline" screen. Only `/site` pages are cached, and the cache is wiped on sign-out. Queued updates are tied to the user who made them and are only uploaded under that same account.
- **Forgot password:** single-use, hashed, 1-hour tokens; the response is identical whether or not the email exists. Set `RESEND_API_KEY`, `MAIL_FROM` and `APP_URL` to send real email; without them the message is printed to the server log (dev mode). Managers can still issue a temporary password from the Team page.

## Known limits

- Camera capture (`capture="environment"`) and iOS Safari behaviour are untested on real devices. iOS can evict cached pages and IndexedDB after long inactivity, so very old queued updates on an unused iPhone are not guaranteed.
- Login throttling counts failures per account+address (5 / 15 min), per account (30 / hour) and per address (20 / 15 min), in the database. It trusts the first `X-Forwarded-For` entry, so run it behind a proxy that sets that header. No two-factor authentication.
- **Custom roles** (Settings → Roles & permissions, Director-only by default) let you grant or withhold a fixed set of capabilities (approvals, finance, operations, team, company settings) independent of someone's base role. The base role still decides the app shell (desktop vs ZUARI Site) and which projects/tasks they can see — a custom role changes what they're allowed to *do*, not what they can *see*. A role can only be assigned to people whose base role matches what it was built from. Role assignment is on the Team page's "Manage" menu; there's no UI yet to assign a role at the moment someone is created.
- Files go to an S3-compatible bucket when `S3_BUCKET` is set (see `.env.example`), otherwise to local disk (`UPLOAD_DIR`; needs a persistent volume in production). `npm run storage:migrate` copies existing local files to the bucket. Photos get an 800px WebP thumbnail at upload.
- Over plain http a production build's Secure cookie is dropped by Safari; set `AUTH_INSECURE_COOKIES=1` for LAN/localhost testing only.
- Procurement has no RFQ / quotation comparison; there is no BOQ engine, GST/tax computation or bank integration. "Paid" is recorded by hand.
- Drawings and documents are stored and versioned but not rendered by a CAD/DWG viewer: PDFs and images open in the browser, Office files download.
- A worker can be marked on only one site per day. Daily reports are generated on demand from live data (not stored snapshots).
- The Map uses OpenStreetMap tiles (an external service); replace the tile URL in `src/components/map-view.tsx` with a provider you have an agreement with for heavy production use.
- Inventory is quantity-based (10 drills, not drill #4821 individually) and a transfer is booked as delivered at once: there is no in-transit or receive-confirmation step. Managers can move stock between any locations in the company; site staff see their site's stock read-only.
- WhatsApp, push, email, AI and Tally integrations were verified against local stand-ins that mimic each service's API, not against the live services. Try each with a real account before relying on it. Tally's XML import depends on your ledger names and setup: import a small batch first.
- Konkani, Hindi and Marathi strings should be reviewed by native speakers; only the core site screens are translated and everything else falls back to English.
- Escalations run only from the scheduled job (`/api/cron/escalate`), not when a page loads: without a cron, none fire.
- Two ZUARI accounts (in different companies) with the same phone number are treated as ambiguous by WhatsApp intake; the sender is asked to contact their manager.
