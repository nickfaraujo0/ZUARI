# ZUARI — Product Requirements Document

| | |
|---|---|
| **Product** | ZUARI (Command Center + ZUARI Site) |
| **Tagline** | Build. Manage. Deliver. |
| **Status** | MVP built; pre-launch hardening |
| **Last updated** | 2026-10-14 |
| **Related** | [Product definition](../ZUARI_Complete_Project_Definition.md) · [Feature overview](../ZUARI_App_Overview.md) · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md) |

---

## 1. Summary

ZUARI is a multi-company construction management platform. It connects the office (planning, money, approvals) with the site (progress, photos, issues, attendance) in one record, so management sees what actually happened on site without chasing WhatsApp groups, spreadsheets and phone galleries.

It ships as two interfaces on one backend:

- **Command Center** (web, desktop-first) for Directors and Accountants.
- **ZUARI Site** (native mobile app plus a mobile-web PWA) for Site Engineers, with a phone layout for Directors (today at a glance, approvals, project status).

Core loop: **PLAN → ASSIGN → BUILD → CAPTURE → VERIFY → ANALYZE → DELIVER**, with data flowing **SITE → CLOUD → OFFICE**.

## 2. Problem

Construction information is scattered across WhatsApp, Excel, email, paper, personal photo galleries and accounting software. The result:

| Pain | Consequence |
|---|---|
| Management learns about site problems late | Delays and rework grow before anyone acts |
| Photos, tasks, costs and documents live in different places | No evidence behind "this is done" |
| Supervisors write reports by hand | Time lost, inconsistent detail |
| Multiple projects run in parallel with no shared view | Directors cannot see portfolio health |
| Completed work has no verification trail | Weak accountability with contractors |
| Approvals happen by phone call or chat | Spend is hard to audit |

## 3. Goals and non-goals

### Goals
1. A supervisor can record progress with photos in **under a minute, with minimal typing, with no signal**.
2. A Director can see the health of every project, and everything waiting on them, from one screen.
3. Every claim of progress has an evidence chain: **project → task → update → photo → person → timestamp**.
4. Money moves through explicit approvals: purchase orders, expenses, change orders, contractor bills.
5. Companies are fully isolated, and each person sees only what their role allows.

### Non-goals (for now)
- A full ERP: no general ledger, GST computation, bank integration or payroll.
- A BOQ/estimating engine or RFQ quotation comparison.
- A CAD/DWG/BIM viewer (PDFs and images only).
- Two-factor authentication and SSO.
- Individually tracked tools (inventory is quantity-based).

## 4. Users and roles

| Role | Interface | Primary job | Sees |
|---|---|---|---|
| **Director** | Command Center; manager phone layout | Run the company and its projects day to day: operations, team, settings; approve all spend | Whole company |
| **Site Engineer** | ZUARI Site | Do, record and verify the work: progress, attendance, issues, delays, stock, drawings | Member projects, all tasks |
| **Accountant** | Command Center (desktop) | Budgets, expenses, payments | Whole company, read-only on operations |

Any number of people can hold each role. **Project Manager**, **Site Supervisor** and **Contractor** are retired: they stay in the database schema so they could return, but can't be assigned. Existing people were converted (Project Managers → Directors, Site Supervisors → Site Engineers, contractor logins deactivated).

Capabilities (create projects, approve expenses, certify bills, …) are a fixed catalogue, and each role has a standard set. **Custom roles** (capability sets on top of a base role) are built but switched off for now, so everyone has the standard set for their role.

Target customers: construction companies, real-estate developers and general or specialist contractors running several projects at once. Initial market: Goa, India, then Karnataka and Maharashtra.

## 5. Principles

1. **Site is for capture, office is for control.** The mobile app is not a shrunken dashboard.
2. **Photo-first.** Evidence beats typed reports.
3. **Works with bad signal.** Capture is never lost; it queues and syncs.
4. **One source of truth.** Same database, permissions and history for web and mobile.
5. **Indian construction workflows.** Rupees, RA bills with retention/TDS/GST fields, monsoon delays, IST, local languages.
6. **Server decides.** All authorization is enforced server-side; clients only hide UI.

## Distribution plan (current decision)

| Platform | How users get ZUARI | Account needed |
|---|---|---|
| **Desktop / laptop** | Web dashboard (Command Center) in any modern browser | None |
| **Android** | Native ZUARI Site app, downloaded as an APK from `/get-app` on our website and installed directly (no Play Store) | Free Expo account to build; no Google Play account |
| **iPhone / iPad** | ZUARI Site in **Safari**, added to the home screen (PWA at `/site`) | None (no Apple Developer Program) |

Consequences we accept for now:
- **Android:** users allow "install from this source" once; updates are not automatic (JS-only fixes can ship over the air with EAS Update; anything native needs a new APK download). Some company-managed phones block sideloading.
- **iPhone:** no native camera module or background upload; the offline queue lives in browser storage, which iOS can clear for sites unused for a long time (we request persistent storage and tell users to open it weekly). Push needs iOS 16.4+ and the home-screen install.
- Store listings (Play Store, App Store/TestFlight) move to "Later" and are triggered by the first paying customer that requires them.

## 6. Requirements

Priority: **P0** must work for launch · **P1** expected soon after · **P2** later.
Status: ✅ built · 🟡 partial · ⬜ not built.

### 6.1 Accounts, companies and access
| ID | Requirement | Pri | Status |
|---|---|---|---|
| A1 | Sign up a company; first user is Director | P0 | ✅ |
| A2 | Email + password sign-in; web cookie session and mobile bearer token | P0 | ✅ |
| A3 | Failed-login throttling per account+address, per account, per address | P0 | ✅ |
| A4 | Password change, forgot/reset by single-use expiring link, admin reset | P0 | ✅ |
| A5 | Deactivating a user or changing a password signs out other sessions | P0 | ✅ |
| A6 | Custom roles with capability sets (built; switched off while ZUARI uses three fixed roles) | P1 | ✅ |
| A7 | Two-factor authentication | P2 | ⬜ |
| A8 | Assign a custom role at user creation | P2 | ⬜ |

### 6.2 Projects and planning
| ID | Requirement | Pri | Status |
|---|---|---|---|
| P1 | Create/edit projects (type, status, location, dates) | P0 | ✅ |
| P2 | Phases from a company default template | P0 | ✅ |
| P3 | Tasks: assignee, priority, due date, comments | P0 | ✅ |
| P4 | Status flow Not started → In progress → Completed → Verified; progress rolls up task → phase → project | P0 | ✅ |
| P5 | Quantity-measured tasks drive progress and status | P1 | ✅ |
| P6 | Portfolio Timeline, Calendar and Map | P1 | ✅ |
| P7 | Weather outlook, weather-sensitive task flags, delay log by cause | P1 | ✅ |
| P8 | Project health explanation and weekly summary | P1 | ✅ |

### 6.3 Site capture (ZUARI Site)
| ID | Requirement | Pri | Status |
|---|---|---|---|
| S1 | Home: today's tasks, counts, project progress, unread | P0 | ✅ |
| S2 | Progress update with photos, task, block/floor/area, quantity | P0 | ✅ |
| S3 | Issue report with photo, severity, optional task | P0 | ✅ |
| S4 | Site update (notes + photos) | P0 | ✅ |
| S5 | Daily attendance incl. overtime | P0 | ✅ |
| S6 | Offline queue with automatic retry and duplicate protection | P0 | ✅ |
| S7 | Material requests, stock movements, inventory view | P1 | ✅ |
| S8 | Inspections, safety records, drawings with issue pins (mobile web) | P1 | ✅ |
| S9 | English, Hindi, Marathi, Konkani for core site screens | P1 | 🟡 (needs native-speaker review) |
| S10 | Native push notifications | P1 | ⬜ |
| S11 | Resumable/direct-to-storage photo upload | P1 | ⬜ |
| S12 | Public `/get-app` page: Android APK download, iPhone add-to-home-screen steps, platform detected | P0 | ✅ (APK link set by `ANDROID_APK_URL`) |
| S13 | iPhone PWA hardening: persistent-storage request, offline shell, install guidance | P0 | 🟡 (storage request + guidance done; real-iPhone test pending) |
| S14 | Play Store and App Store/TestFlight listings | P2 | ⬜ (deferred, see Distribution plan) |

### 6.4 Quality, safety, evidence
| ID | Requirement | Pri | Status |
|---|---|---|---|
| Q1 | Reusable inspection checklists; failed items raise snags | P1 | ✅ |
| Q2 | A task with inspections cannot be Verified until the latest one passes | P1 | ✅ |
| Q3 | Safety incidents, near misses, toolbox talks, days-without-incident | P1 | ✅ |
| Q4 | Photo gallery filters; same-location compare slider and time-lapse | P1 | ✅ |
| Q5 | Client portal: revocable no-login link showing only photos marked Share | P1 | ✅ |
| Q6 | Warranty/defect-liability tracker and printable Project Passport | P1 | ✅ |
| Q7 | RFIs with answer/close/reopen | P1 | ✅ |

### 6.5 Money
| ID | Requirement | Pri | Status |
|---|---|---|---|
| F1 | Budget per project and category | P0 | ✅ |
| F2 | Expenses: record → approve → pay | P0 | ✅ |
| F3 | Purchase orders: draft → approve → ordered → received (books stock) | P0 | ✅ |
| F4 | Contractor RA bills: measured items, retention/TDS/GST, certify, invoice | P1 | ✅ |
| F5 | Change orders; approval adds amount to budget | P1 | ✅ |
| F6 | Spent / committed / remaining cost overview | P1 | ✅ |
| F7 | Tally payment-voucher XML export | P2 | ✅ (unverified against live Tally) |
| F8 | RFQ/quotation comparison, GST computation, bank integration | P2 | ⬜ |

### 6.6 Materials, workforce, inventory, documents
| ID | Requirement | Pri | Status |
|---|---|---|---|
| M1 | Material catalogue, per-project ledger, low-stock alerts | P0 | ✅ |
| M2 | Workers, trades, rates, contractors | P0 | ✅ |
| M3 | Warehouses and site stock for tools/equipment; dated transfers with printable challan | P1 | ✅ |
| M4 | Document versioning with audience control (managers / team / external) | P0 | ✅ |
| M5 | Transfer in-transit and receive-confirmation step | P2 | ⬜ |

### 6.7 Insights, reporting, automation
| ID | Requirement | Pri | Status |
|---|---|---|---|
| I1 | Analytics: schedule performance, throughput, spend | P1 | ✅ |
| I2 | Auto-assembled printable Daily Site Report | P1 | ✅ |
| I3 | Ask ZUARI: AI answers with citations over only the asker's permitted data; 20/hour limit | P1 | ✅ |
| I4 | CSV export; CSV import for workers, materials, suppliers, contractors | P1 | ✅ |
| I5 | Escalation rules, email digests, web push, WhatsApp send and receive | P1 | ✅ (verified against local stand-ins only) |
| I6 | Global search | P1 | ✅ |

### 6.8 Platform and operations
| ID | Requirement | Pri | Status |
|---|---|---|---|
| X1 | Files in S3-compatible storage with thumbnails; local-disk fallback | P0 | ✅ |
| X2 | Container image, health endpoint, migrations on start | P0 | ✅ |
| X3 | CI: typecheck, lint, tests, build, bundle, image start | P0 | 🟡 (written, never run on a remote) |
| X4 | Error tracking and product analytics | P1 | ⬜ |
| X5 | Scheduled jobs wired to a real scheduler | P0 | ⬜ (needs hosting) |
| X6 | Backups tested by a restore | P0 | ⬜ |

## 7. Key user journeys

**J1. Site Engineer logs progress (no signal).** Opens ZUARI Site → Capture → Progress → takes photos, picks task and block/floor → Submit. With no signal the item is saved on the phone and the user sees it was saved. It uploads when signal returns, exactly once.

**J2. Issue to resolution.** Site Engineer reports an issue with a photo → the Director is notified → assigns and tracks it → marks resolved → closed, with full activity history.

**J3. Verify work.** Task reaches Completed with photo evidence → if inspections exist, the latest must pass → Site Engineer or Director marks Verified → progress rolls up.

**J4. Spend approval.** Accountant records an expense → Director sees it under Approvals on web or mobile → approves → accountant marks paid → appears in cost overview and Tally export.

**J5. Contractor bill.** Contractor-measured items entered → bill submitted → Director certifies (retention/TDS/GST shown) → finance raises it as an expense.

**J6. Client update.** Director marks selected photos Share and creates a revocable link → client sees only those photos, no login.

## 8. Success metrics

| Metric | Target (first 90 days of live use) |
|---|---|
| Time to submit a progress update | median < 60 s |
| Share of active site users submitting ≥ 1 update on a working day | ≥ 70% |
| Updates queued offline that reach the server | 100%, no duplicates |
| Tasks Completed with ≥ 1 photo | ≥ 80% |
| Director weekly active use of Overview/Approvals | ≥ 3 days/week |
| Median time from expense recorded to decision | < 24 h |
| Cross-tenant data exposure incidents | 0 |
| P1 app availability | ≥ 99.5% |

## 9. Non-functional requirements

- **Security:** server-side authorization on every query and action; tenant filter on every company-owned table; files served only after an access check; magic-byte validation; httpOnly/secure cookies; hashed single-use reset tokens.
- **Privacy:** Ask ZUARI sends only the asking user's permitted data to the model provider.
- **Reliability:** idempotent submissions (client-generated ids); health endpoint; migrations applied on deploy.
- **Performance:** list pages bounded and filtered server-side; thumbnails for lists; budgets set in [ROADMAP](ROADMAP.md) (see "Scale").
- **Accessibility and usability:** 44pt+ touch targets on site screens, no input zoom on iOS, usable one-handed.
- **Localisation:** IST, INR formatting, four site languages.
- **Operability:** structured logging, error tracking, restore-tested backups (open).

## 10. Dependencies and external services

| Service | Used for | Required |
|---|---|---|
| PostgreSQL 16 | All data | Yes |
| S3-compatible bucket | Photos and documents | Yes in production |
| Email (Resend) | Resets, digests, summaries | Recommended |
| Anthropic API | Ask ZUARI | Optional |
| Meta WhatsApp Cloud API | Alerts, inbound photos/issues | Optional |
| Web Push (VAPID) | Browser notifications | Optional |
| Open-Meteo | Weather | No key needed |
| OpenStreetMap tiles | Map | Replace for heavy use |
| Expo EAS (free account) | Building the Android APK | Yes for Android |
| Apple Developer / Google Play | Store listings | Not for now (deferred) |

## 11. Risks and open questions

| Risk / question | Impact | Mitigation / next step |
|---|---|---|
| Site connectivity is worse than assumed | Lost trust | Offline queue exists; test on real low-signal devices; add resumable uploads |
| iOS may evict cached pages/IndexedDB on the mobile-web PWA | Lost queued items on idle iPhones | Prefer the native app; warn in PWA |
| Integrations tested only against stand-ins | Failures at first real use | Run each against a real account before launch |
| Translations unreviewed | Poor trust in Hindi/Marathi/Konkani | Native-speaker review |
| Camera behaviour untested on real devices | Capture failures | Device test matrix before launch |
| Pricing and packaging undefined | Cannot launch commercially | Decide per-seat vs per-project |
| Data residency / retention policy undefined | Compliance questions from customers | Decide hosting region and retention |

## 12. Release plan

1. **Private beta** with one Goa contractor: real hosting, bucket, backups, cron, real-device tests.
2. **Pilot** with 2–3 companies: error tracking, push notifications, translation review.
3. **General availability:** pricing, onboarding, support process, store listings.

See [ROADMAP](ROADMAP.md) for sequencing.
