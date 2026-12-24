# Changelog

All notable changes. Format follows [Keep a Changelog](https://keepachangelog.com); versions are not tagged yet.

## [Unreleased] — 2026-10

### Added
- **Several roles per person, and "view as":** a Director can tick extra roles for anyone (including themselves) on the Team page; that person gets **Switch role** (desktop user menu, phone More tab) and works fully in each role, with a "Working as …" strip while not in their main role. Directors can also **view the app as** any active person in the company (Team → Manage, or Switch role): the whole app runs as that person, an amber banner stays on screen with Stop viewing, and anything done is saved as that person with "done by <Director> while viewing as <person>" in the activity log (starting and stopping are logged too). Personal settings (profile, password, push on this device) are blocked while viewing. Both switches are cookies re-checked on every request, so they can't be forged by someone who isn't a Director or doesn't hold the role. Web only; the native app is unchanged. New column `User.extraRoles` (migration `20261224110000_extra_roles`); the demo seed makes Nick also the Accountant.

### Changed
- **Three roles:** ZUARI now uses only Director, Site Engineer and Accountant; any number of people can hold each. Directors run operations and approvals (former Project Manager duties). Migration `20261224100000_three_roles` converts existing people: Project Managers → Directors, Site Supervisors → Site Engineers, Contractor logins deactivated and signed out (their contractor companies, crews and workers stay), custom role assignments cleared. The retired roles stay in the schema so they can return; they can't be assigned or reactivated. Custom roles are switched off (`CUSTOM_ROLES_ENABLED` in `lib/roles.ts`); saved ones are kept. The demo seed creates only the three roles.

### Added
- **Live updates:** open screens (dashboard and ZUARI Site) refresh themselves when anything changes in the company — within about 10 seconds while visible, and immediately when the app returns to the foreground or the connection comes back. Refreshes wait while someone is typing. Every successful server action (including the phone app's API and WhatsApp updates) bumps a per-company counter (`LiveStamp`, migration `20261224090000_live_stamp`) that screens poll at `/api/live`.
- **Phone layout for directors and managers:** phones and the installed app open ZUARI Site for every role except accountants; computers and tablets open the dashboard. The choice can be switched either way (`/api/view?to=phone|desktop`) and is remembered per device. Office roles get Today (waiting decisions, workers on site, check-ins to review, open issues, overdue tasks, projects), Approve (one-tap material requests, purchase orders, expenses, contractor bills and change orders), Projects (health, progress, budget for finance roles, issues, phases, photos) and a check-ins review screen; Scan attendance is on the + button. Change orders now also appear in "waiting on you" on the dashboard. The app name in the manifest is now ZUARI.
- **ID card attendance (web and ZUARI Site):** printable QR ID cards for workers (`/workforce/cards`, reissue a lost card). In ZUARI Site, Attendance now opens a live card scanner: the supervisor photographs the worker holding their card and chooses Present or Half day. Each check-in stores the photo (stamped with name, date/time and GPS), the time on the server's clock (phone clock corrected via `/api/time`), GPS position and accuracy, distance from the project's coordinates, and whether the server could read the same card in the photo. Works offline through the existing queue. The Workforce page lists check-ins with on-site/off-site and card badges. The tap list remains as a fallback and is marked "no photo". New migration `20261223090000_attendance_cards`; new dependencies `qrcode`, `jsqr`.
- **Distribution plan:** web dashboard on desktop, Android app downloaded from the website, iPhone via Safari. New public `/get-app` page (detects the phone, Android APK button from `ANDROID_APK_URL`, iPhone add-to-home-screen steps), linked from sign-in; `apk` EAS profile; the PWA now asks the browser to keep its offline data.
- **Monorepo** with imported histories of `zuari/` and `mobile/`; new `packages/shared` (`@zuari/shared`): enums, permission catalogue and Zod API schemas, with a drift check against the Prisma schema.
- **Object storage:** S3-compatible driver (R2, S3, B2, MinIO) with local-disk fallback; files are streamed; 800px WebP thumbnails generated at upload and used in lists; `npm run storage:migrate`.
- **Deploy tooling:** Dockerfile (Node 24, standalone, non-root, migrations on start), `docker-compose.prod.yml`, `fly.toml`, `/api/health`, `mobile/eas.json` profiles, `scripts/backup-db.sh`, `DEPLOY.md`.
- **CI** (GitHub Actions): shared tests, web typecheck/lint/tests/build, mobile typecheck/lint/bundle, Docker start check, optional browser acceptance.
- **Mobile token refresh:** `POST /api/mobile/refresh`; mobile tokens now last 7 days and renew on launch and foreground.
- **Tests:** Vitest suites for task rules, access scopes, storage, rate limiter, login throttling and the shared package; Maestro flows for mobile.
- **Documentation:** PRD, tech stack, architecture, API, data model, security, testing, roadmap, contributing, runbook.

### Changed
- **Login throttling** is now per account+address (5 / 15 min), per account (30 / h) and per address (20 / 15 min), stored in Postgres. Previously one account lock could be triggered by anyone typing the email.
- **Ask ZUARI** rate limit moved from process memory to the database.
- Mobile capture rejects oversized uploads from the request header before reading the body, and each photo is size-checked before buffering.
- Release builds of the mobile app refuse to start unless `EXPO_PUBLIC_API_URL` is https.
- Mobile lint fixes (attendance state derivation, web-view effect, tab icon component).
- Web: photo cards request thumbnails; hero images still load the original.

### Fixed
- Rate limiter used the app clock against stored timestamps and could stretch or shorten a window; it now uses the database clock.
- README claimed escalations also run on page load; they run only from the cron endpoint.

### Security
- See [docs/SECURITY.md](docs/SECURITY.md) for the control list and known gaps (no 2FA; trusts first `X-Forwarded-For`; no CSP yet).

## [0.1.0] — MVP (2026-09)

Command Center and ZUARI Site with: multi-company accounts and roles, custom roles, projects/phases/tasks, photo-first capture with offline outbox, issues and snags, inspections with verify gate, safety, weather and delay log, quantity-measured tasks, workforce and attendance, materials and procurement, inventory with transfers and challans, budgets, expenses, contractor RA bills, change orders, RFIs, documents with versions and audiences, client portal, handover/passport, analytics, daily reports, Ask ZUARI, escalations, digests, web push, WhatsApp in/out, Tally export, CSV import/export, and four site languages.
