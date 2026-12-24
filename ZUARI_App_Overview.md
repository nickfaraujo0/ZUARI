# ZUARI — Complete App Overview

**Build. Manage. Deliver.** — a multi-company construction management platform.

ZUARI connects the people running projects from the office with the people building on site. One backend serves two interfaces:

| Interface | Where it lives | Built for |
|---|---|---|
| **Command Center** (web) | `zuari/` — Next.js, desktop-first | Directors and Accountants — planning, control, finance, analysis |
| **ZUARI Site** (mobile) | `mobile/` — Expo / React Native (plus a mobile-web PWA at `/site/*`) | Site Engineers — execution and capture; Directors get a phone layout for approvals and project status |

Core workflow: **PLAN → ASSIGN → BUILD → CAPTURE → VERIFY → ANALYZE → DELIVER**
Core data flow: **SITE → CLOUD → OFFICE**. A supervisor records what happened; ZUARI structures it; management sees the same record on the desktop.

---

## 1. Repository layout

```
ZUARI/
├── zuari/              Web app + the API for both clients (Next.js 16, Prisma, Postgres)
├── mobile/             ZUARI Site native app (Expo 57, React Native 0.86, Expo Router)
├── packages/shared/    @zuari/shared — enums, permissions catalogue, API contract (Zod)
├── ZUARI_Complete_Project_Definition.md   Product vision and brand
└── ZUARI_Claude_MVP_Build_Prompt.md       Original build brief
```

---

## 2. Tech stack

| Layer | Web (`zuari/`) | Mobile (`mobile/`) |
|---|---|---|
| Framework | Next.js 16 (App Router, server actions), React 19 | Expo 57, React Native 0.86, Expo Router |
| Language | TypeScript | TypeScript |
| UI | Tailwind 4, Lucide icons, Leaflet maps | Native components, `@expo/ui`, Reanimated, FlashList |
| Data | Prisma 6 + PostgreSQL 16 (Docker) | TanStack Query, AsyncStorage |
| Auth | bcrypt hashes, signed JWT (`jose`) in httpOnly cookie | Bearer token in `expo-secure-store` |
| Validation | Zod | Zod schemas from `@zuari/shared` |
| Offline | Service worker + IndexedDB outbox (mobile web) | Persistent outbox queue + cached GETs |
| Notifications | Web push (`web-push`), email (Resend), WhatsApp | Via the same server |
| Media | Photos on local disk (`UPLOAD_DIR`), swappable storage layer | `expo-image-picker`, `expo-image-manipulator` |
| Testing | Playwright end-to-end scripts in `zuari/e2e/` | Same scripts audit the `/site` pages |

Everything works locally without external services; each integration switches on when its environment variables are set.

---

## 3. Roles and access

| Role | Interface | Scope |
|---|---|---|
| **Director** | Command Center; on a phone, the manager layout (Today · Approve · Projects) | Whole company; every capability: runs operations (projects, tasks, workforce, materials, procurement, documents), team and settings, finance, and all approvals |
| **Site Engineer** | ZUARI Site | Member projects, all work in them; records progress, attendance (ID card scan), issues, delays and stock; verifies tasks, uploads drawings |
| **Accountant** | Command Center (desktop only) | Whole company, read-only on operations; budgets, expenses, payments |

Any number of people can hold each role. Earlier versions also had **Project Manager**, **Site Supervisor** and **Contractor**. They are retired: the values stay in the database schema so they could return, but they can't be assigned, and accounts that held them can't be reactivated. Existing people were converted (Project Managers → Directors, Site Supervisors → Site Engineers, contractor logins deactivated; contractor companies, crews and workers are kept).

**Capabilities** (the fixed catalogue in `@zuari/shared/permissions`), grouped as:

- **Company:** create projects · company settings · add people & reset passwords · deactivate accounts
- **Operations:** manage day-to-day operations · record site activity · upload documents & drawings
- **Finance:** set budgets · record expenses · record payments
- **Approvals:** approve purchase orders · approve expenses · approve change orders · certify contractor bills

**Several roles and "view as".** A Director can give anyone extra roles (Team → Manage → *Can also work as*), including themselves; that person switches with **Switch role** (desktop user menu, phone More tab) and works fully in each role. A Director can also **view the app as** any active person in the company: they see exactly that person's projects, tasks and screens, under an amber "Viewing as" banner with *Stop viewing*. Anything they do is saved as that person and the activity log adds "done by <Director> while viewing as <person>". Profile, password and this device's push notifications can't be changed while viewing. Web and PWA only.

**Custom roles** are switched off for now (`CUSTOM_ROLES_ENABLED` in `src/lib/roles.ts`): the role editor is hidden and everyone has the standard capabilities of their role. Saved custom roles are kept in the database. When switched on, a custom role grants or withholds capabilities on top of a base role; the base role still decides the app shell and what data a person can *see*.

**How authorization works:** it is enforced server-side in one place (`src/lib/access.ts`). Scope helpers inject tenant and membership filters into every query. Directors and Accountants see the whole company; Site Engineers see the projects they are members of. Every server action re-checks role and project access. Pages return 404 rather than revealing another company's data. Clients only use the capability list to show or hide UI.

---

## 4. Web — Command Center

Navigation is grouped as below (items appear according to capabilities).

### 4.1 Overview & portfolio
- **Dashboard** — company-wide cards: project health, progress, open issues, activity, weather, escalations.
- **All Projects** — portfolio list; create / edit projects (type: residential, commercial, hospitality, institutional, other; status: planning, active, on hold, completed).
- **Timeline** — portfolio Gantt-style view across projects.
- **Calendar** — milestones, due dates and rain-affected days.
- **Map** — projects plotted on OpenStreetMap (Leaflet).

### 4.2 Per-project workspace (`/projects/[id]/…`)
| Tab | What it does |
|---|---|
| Overview | Progress, phases, health explanation, key figures |
| Timeline | Phases and tasks over time; phase progress = mean of its tasks, project progress = mean of phases |
| Tasks | Create, assign, prioritise (low → urgent); status Not started → In progress → Completed → **Verified**; measure by **quantity** (e.g. m³) so progress follows quantity done; task comments |
| Site | Site reports and updates from the field |
| Photos | Gallery filterable by block / floor / area; same-location **compare slider** and time-lapse; mark photos *Share* for the client portal |
| Issues | Issues / snags with severity and status (Open → Assigned → In progress → Resolved → Closed); **pin issues on drawings** |
| Team | Project members and roles |
| Documents | Project-scoped files |
| Handover | Warranty / defect-liability tracker with expiry alerts |
| Passport | Printable **Project Passport** |
| Compare | Before/after photo comparison |

### 4.3 Operations
- **Tasks** — company-wide task board across projects.
- **Workforce** — workers, trades, rates; daily **attendance** (present / absent / overtime); one site per worker per day.
- **Contractors** — contractor companies linked to their workers and crews (contractors no longer have their own logins).
- **Materials** — catalogue plus per-project stock ledger (received − used ± adjustments), low-stock alerts, **material requests** raised from site.
- **Procurement** — suppliers and **purchase orders**: draft → Director approves → ordered → delivery received (books stock into the ledger).
- **Suppliers** — supplier directory.
- **Inventory** — tools, equipment and scaffolding across **warehouses and sites**: receive, **transfer** between locations (dated, with vehicle and driver, printable **challan**), write-off, stock counts; live stock per location, dated history per item and per location, "Equipment on site" on each project. Quantity-based; transfers are booked as delivered immediately.

### 4.4 Finance
- **Budget** — per project and category.
- **Expenses** — accountant records → Director approves → marked paid.
- **Payments** — paid-expense register and cost overview (spent / committed / remaining).
- **Contractor bills (RA bills)** — measured items, cumulative quantities, retention / TDS / GST; contractor submits → Director **certifies** → finance raises it as an expense.
- **Change orders** — scope/cost changes with approval; an approved amount is added to the project budget.
- **Tally integration** — bank ledger settings and payment-voucher XML export.

### 4.5 Quality, safety and site records
- **Inspections** — reusable checklists; a **failed item raises a snag**; re-inspection resolves it; a task with inspections **cannot be Verified** until its latest inspection passes.
- **Safety** — incidents, near misses, hazards, **toolbox talks** (with attendees), days-without-incident, PPE checks.
- **RFIs** — requests for information with answer, close and reopen.
- **Drawings** — versioned drawings; issue pins are tied to the drawing version.
- **Delay log** — delays by cause, with rain days suggested from weather records.
- **Weather** — rain outlook per project (Open-Meteo, no key); weather-sensitive tasks flagged.

### 4.6 Documents
- Drawings, contracts, BOQs, invoices, certificates with **version history**.
- **Audience control:** managers only / project team / external (contractors).
- PDFs and images open in the browser; Office files download. There is no CAD/DWG viewer.

### 4.7 Insights & reporting
- **Ask ZUARI** — AI answers with citations over *only the asking user's permitted data* (Anthropic API; without a key, deterministic health explanations are used). Limit: 20 questions per user per hour.
- **Analytics** — schedule performance, throughput, spend.
- **Reports** — auto-assembled printable **Daily Site Report** (generated live from current data).
- **Weekly summary** and explained project health.
- **Exports** — Excel-compatible CSV export; CSV **import** for workers, materials, suppliers, contractors; Tally voucher XML.
- **Search** — global search across the data a user may see.

### 4.8 Company administration
- **Team** — add people as Director, Site Engineer or Accountant, reset passwords (temporary password), deactivate/reactivate.
- **Settings** — company profile, default phase template, **escalation thresholds**, Tally bank ledger.
- **Roles & permissions** — custom roles; switched off for now (see section 3).
- **Profile** — own details, language, phone number (used for WhatsApp matching), password change, push toggle.
- **Notifications** — in-app inbox.

### 4.9 Public and auth pages
- **Login, signup, forgot / reset password** — single-use hashed 1-hour reset tokens; identical response whether or not the email exists.
- **Client portal** (`/share/[token]`) — no-login link showing only photos marked *Share*; revocable.

---

## 5. Mobile — ZUARI Site

**How people get it:** Android users download the app from `/get-app` on the ZUARI website and install it directly (no Play Store). iPhone users open ZUARI Site in Safari and add it to the home screen (no App Store). Office staff use the web dashboard.

The mobile app is **not** the dashboard made responsive; it prioritises today's tasks, quick capture, minimal typing and large touch targets. The app adapts to who signs in (`shell` returned by the login/profile endpoint):

### 5.1 Site Engineer — native capture UI
Bottom tabs: **Home · Tasks · Capture (+) · More**

| Screen | Purpose |
|---|---|
| **Home** | Today's tasks, completed / remaining counts, project progress, unread notifications |
| **Tasks** | Assigned tasks, filter active / done; open a task to update status and progress |
| **Capture** | Three modal forms: **Progress** (photos, task / activity, block / floor / area, quantity), **Issue** (title, photo, severity, optional related task), **Site update** (notes and photos) |
| **Attendance** | Mark each worker present / absent / overtime for a project and date |
| **More** | Native module screens (below), profile, language, sign out |

Native **server-driven module screens** (`/m/[module]`) list and open detail pages for: projects, tasks, procurement, expenses, bills, change orders, RFIs, issues, budget, materials, inventory, documents. Each detail screen can offer actions the user is entitled to.

Mobile web (`/site/*`, installable PWA) additionally covers: add progress, report issue, site update, attendance, delay log, drawings with pinned issues, inspections, safety, materials and requests, inventory, notifications, profile. Its UI is available in **English, Hindi, Marathi and Konkani** (core screens; others fall back to English).

### 5.2 Office roles (Director, Accountant) — native shell, approval-focused
Bottom tabs: **Overview · Approvals · Projects · Tasks · More**

- **Overview** — key stats, items waiting on the user, project progress and budget used.
- **Approvals** — approve purchase orders and expenses, mark expenses paid, certify or send back bills, invoice certified bills, answer or close RFIs (each gated by capability).
- **Projects / Tasks** — native lists and details.
- **More** — the full Command Center menu; screens without a native version open the web app in an in-app web view, signed in through a one-time handoff code.

### 5.3 Offline behaviour
- **Cached reads:** the last good response of each GET is stored, so lists and capture forms open with no signal.
- **Outbox:** a capture is sent immediately; without signal it is saved (photos copied to app storage) and retried on reconnect, app foreground, and every 30 seconds. Each submission has a client-generated id, so retries never create duplicates.
- **Sync status:** waiting / failed items are visible; queued items upload only under the account that created them.
- **Mobile web:** a service worker pre-caches the core `/site` screens after sign-in (production builds), clears the cache on sign-out, and shows a clear "You are offline" screen for pages not yet visited.

---

## 6. Backend and API

One Next.js server owns the database, business rules and both clients.

**Web** uses server actions (`src/actions/*`) for mutations. **Mobile** calls `/api/mobile/*` with a bearer token:

| Endpoint | Purpose |
|---|---|
| `POST /login`, `GET /me`, `POST /handoff` | Sign-in, profile and menu, one-time code for the web view |
| `GET /home`, `GET /tasks`, `GET /overview` | Home, task lists, office overview |
| `GET /capture-context`, `POST /capture/[kind]` | Projects/tasks for the forms; submit progress / issue / update (idempotent) |
| `GET /attendance` (and submit) | Worker lists and attendance |
| `GET /m/[module]`, `GET /m/[module]/[id]` | Server-driven lists and details |
| `POST /act` | Run an approval or other action on a record |

Other routes: `/api/photos/[id]` and `/api/documents/[versionId]` (tenant- and project-checked file serving), `/api/export/[kind]`, `/api/share/[token]/photos/[id]`, `/api/whatsapp/webhook`, `/api/cron/[job]`.

**Shared contract:** `packages/shared` holds the Zod schemas for these responses, the enums (checked against `schema.prisma` by `npm run check:prisma`) and the capability catalogue, so a change on one side becomes a compile error on the other. The login route already validates with it; other routes are still to be migrated.

### Key behaviours
- **Evidence chain:** Project → Task → ProgressUpdate → ProgressPhoto → User + timestamp.
- **Progress model:** status ↔ progress rules in `src/lib/task.ts`; `recomputeProgress` rolls tasks up to phases and projects.
- **Photos:** validated by magic bytes (JPEG / PNG / WebP, ≤10 MB, ≤8 per submission), compressed client-side to ≤1600 px, stored under `uploads/<company>/<project>/`.
- **Multi-tenancy:** every company-owned table carries `companyId`; companies are isolated.
- **Time:** India Standard Time throughout.

### Automation and integrations
| Feature | Needs | Notes |
|---|---|---|
| Email (resets, digests, summaries) | `RESEND_API_KEY`, `MAIL_FROM`, `APP_URL` | Printed to the server log if unset |
| Web push | VAPID keys | HTTPS required (localhost exempt) |
| WhatsApp | Meta credentials | Send reports and alerts; **receive photos and issues** from users matched by phone number |
| Ask ZUARI | `ANTHROPIC_API_KEY` | Optional `ASK_MODEL` |
| Scheduled jobs | `CRON_SECRET` | `POST /api/cron/escalate`, `digest-daily`, `digest-weekly`, `weekly-summary` |
| Weather | none | Open-Meteo |

**Escalation rules** flag overdue tasks and stale issues per company thresholds; escalations also run opportunistically when a manager loads a page.

---

## 7. Data model (Prisma, summarised)

- **Company & people:** Company, User, CustomRole, ProjectMember, PasswordReset, PushSubscription
- **Projects & work:** Project, ProjectPhase, Task, TaskComment, ProgressUpdate, ProgressPhoto, Issue, SiteReport, DelayLog, ActivityLog, Notification, ClientShare
- **Workforce:** Contractor, Worker, Attendance
- **Materials & procurement:** Material, MaterialTxn, MaterialRequest, Supplier, PurchaseOrder, PurchaseOrderLine
- **Inventory:** Warehouse, InventoryItem, InventoryTransfer, InventoryTxn
- **Finance:** BudgetLine, Expense, RABill, RABillLine, ChangeOrder
- **Documents:** Document, DocumentVersion
- **Quality & safety:** InspectionTemplate, Inspection, InspectionItem, SafetyIncident, ToolboxTalk, ToolboxAttendee, Warranty, Rfi
- **Messaging:** WaInbound

---

## 8. Account security
- 5 wrong passwords lock an account for 15 minutes (per account, not per IP).
- Changing or resetting a password, or deactivating a user, signs out their other sessions.
- The user row is re-read on every request, so role changes and deactivation apply immediately.
- No two-factor authentication yet.

---

## 9. Running it

```bash
# Web + API
cd zuari
cp .env.example .env          # set AUTH_SECRET (openssl rand -hex 32)
npm install
npm run db:up                 # Postgres 16 on port 5434
npx prisma migrate deploy
npm run db:seed               # demo companies, projects, photos, issues
npm run dev                   # http://localhost:3100

# Mobile
cd ../mobile
npm install
npx expo start                # a = Android, i = iOS simulator, or scan the QR code
# Real phone: EXPO_PUBLIC_API_URL=http://<your-mac-ip>:3100 npx expo start
```

Demo sign-ins (password `zuari-demo-2026`, all `@coastalindia.demo`): Directors `nick.araujo@…`, `priya.naik@…`, `rohan.desai@…`; Site Engineers `carlos.fernandes@…`, `anita.dsouza@…`, `joao.pereira@…`, `vikram.shetty@…`; Accountant `maria.gomes@…`. The contractor login `suresh.fernandes@…` is kept deactivated, plus a second isolated company, `meera.kamat@konkanbuilders.demo`.

Release builds for mobile: `npx eas build --platform all`, then `npx eas submit`.

---

## 10. Known limits
- Camera capture and iOS Safari behaviour are untested on real devices; iOS may evict cached pages and IndexedDB after long inactivity.
- Photos live on the server's local disk — use a persistent volume or move `src/lib/storage.ts` to object storage for production.
- No RFQ / quotation comparison, BOQ engine, GST computation or bank integration; "paid" is recorded by hand.
- Drawings are not rendered by a CAD viewer.
- Inventory is quantity-based, with no in-transit or receive-confirmation step.
- WhatsApp, push, email, AI and Tally integrations were verified against local stand-ins, not live services; test each with a real account first.
- Hindi, Marathi and Konkani strings need review by native speakers.
- The Ask ZUARI rate limit is per server process.
- The Map uses public OpenStreetMap tiles; use a licensed provider for heavy production use.
- Over plain http a production build's Secure cookie is dropped by Safari; `AUTH_INSECURE_COOKIES=1` is for local testing only.

---

## 11. Suggested next steps
1. Migrate the remaining `/api/mobile/*` routes to the shared Zod schemas.
2. Replace the mobile outbox with a persisted TanStack Query mutation queue on `expo-sqlite`, with resumable photo uploads.
3. Move photo storage to S3 / R2 / Supabase Storage using presigned URLs.
4. Add native push notifications (`expo-notifications`, FCM / APNs).
5. Add Maestro tests for the mobile app and Sentry on both apps.
