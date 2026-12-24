# ZUARI — Architecture

## 1. System context

```
   Office (browser)                    Site (phone)
 ┌─────────────────┐              ┌───────────────────┐
 │ Command Center  │              │  ZUARI Site app   │   (also /site PWA in a browser)
 │ Next.js pages + │              │  Expo / RN        │
 │ server actions  │              │  offline outbox   │
 └────────┬────────┘              └─────────┬─────────┘
          │ cookie session                  │ Bearer token
          ▼                                 ▼
 ┌──────────────────────────────────────────────────────────┐
 │           Next.js server  (one container)                │
 │  server actions · /api/mobile/* · /api/photos · cron …   │
 │  access.ts (tenant + role scopes) · permissions.ts       │
 └───────┬──────────────┬───────────────┬───────────────────┘
         ▼              ▼               ▼
   PostgreSQL     S3-compatible     External: Resend, WhatsApp,
   (Prisma)       bucket            Anthropic, Open-Meteo, Web Push
```

One deployable unit serves both clients. The `@zuari/shared` package holds the contract both sides compile against.

## 2. Repository layout

```
ZUARI/
├── zuari/            Web app + API (Next.js, Prisma)
│   ├── src/app/      (app)/ desktop pages · site/ mobile-web pages · api/ route handlers · (auth)/ share/
│   ├── src/actions/  Server actions (mutations), one file per module
│   ├── src/lib/      access, auth, storage, ratelimit, queries, finance, insights, mobile-modules …
│   ├── prisma/       schema.prisma, migrations, seed
│   ├── tests/        Vitest      e2e/  Playwright scripts
├── mobile/           ZUARI Site (Expo Router: src/app, components, lib)
├── packages/shared/  @zuari/shared (enums, permissions, API schemas)
├── docs/             This documentation
└── Dockerfile, docker-compose.prod.yml, fly.toml, .github/workflows/ci.yml
```

## 3. Request flows

### 3.1 Web (Command Center)
Browser → Next.js server component or server action → `getUser()` (cookie → JWT → user row re-read) → scope helpers → Prisma → HTML/RSC or redirect. Mutations call `revalidatePath` so lists refresh.

### 3.2 Mobile
App → `POST /api/mobile/login` → token (7 days) stored in SecureStore → every call sends `Authorization: Bearer …`. `POST /api/mobile/refresh` swaps it for a fresh one on launch and when returning to the foreground.

Capture (progress, issue, update, attendance) goes to `POST /api/mobile/capture/[kind]` (multipart) which calls **the same server action** as the web form, so validation, permissions and de-duplication are identical.

### 3.3 Offline capture

```
 user taps Submit
      │
      ▼
 build item { clientId, kind, fields, photos }
      │
  online? ──yes──► POST capture ──ok──► done
      │                  │fail(network)
      no                 ▼
      └──────────────► save to outbox (photos copied to app storage)
                           │ retry: on reconnect · on app foreground · every 30 s
                           ▼
                      POST capture (same clientId) ──► server ignores duplicates
```

Queued items are tied to the user who made them and upload only under that account; sign-out clears the queue.

### 3.4 File upload and serving

```
 phone/browser ──multipart──► server action
                                ├─ size check (header, then per file)
                                ├─ magic-byte sniff (JPEG/PNG/WebP; docs: PDF/Office whitelist)
                                ├─ put(original) ─► bucket or UPLOAD_DIR
                                │    key: company/project/uuid.ext
                                └─ sharp → 800px WebP thumbnail
                                     key: <key>.thumb.webp
 read: GET /api/photos/[id]?size=thumb
        ├─ photoScope(user) DB check (tenant + membership + contractor ownership)
        └─ stream from storage (no full buffering), immutable private cache
```

Files are never public. Client-portal photos go through `/api/share/[token]/photos/[id]`, which checks an unrevoked, unexpired link and the photo's `clientVisible` flag.

## 4. Authorization model

Two independent axes, both enforced on the server in `src/lib/access.ts`:

1. **Visibility (structural, by base role).** `projectScope`, `taskScope`, `issueScope`, `photoScope`, `docScope` inject `companyId` and membership filters into every query. Directors and Accountants see the whole company; Site Engineers see their member projects. The retired roles (Project Manager, Site Supervisor, Contractor) still have scope rules in the code but nobody holds them.
2. **Capabilities (what you may do).** A fixed catalogue in `@zuari/shared/permissions`. Each role has a standard set; custom roles (which *replace* it) are switched off for now (`CUSTOM_ROLES_ENABLED` in `src/lib/roles.ts`). `assertCap` guards actions; pages use `hasCap`.

Rules of thumb: every query goes through a scope helper; every action re-checks role and project access; pages 404 rather than reveal another tenant's data.

## 5. Authentication and sessions

- Passwords: bcrypt (cost 11). Unknown emails still perform a hash comparison.
- Web: JWT in `zuari_session` (httpOnly, `sameSite=lax`, `secure` in production, 30 days).
- Mobile: JWT in `Authorization: Bearer`, 7 days, refreshed by the app.
- Revocation: `User.tokenVersion` in the token must match the row; password change/reset or deactivation increments it.
- Mobile web view: a 60-second single-purpose handoff code signs the embedded web view in.
- Throttling (`lib/login.ts`, `lib/ratelimit.ts`): failures counted per account+address (5 / 15 min), account (30 / hour), address (20 / 15 min), in Postgres; the address is the first `X-Forwarded-For` entry, so deploy behind a proxy that sets it.

## 6. Data model overview

48 models, 23 enums. Every company-owned row carries `companyId` (cascade from `Company`). Full table list: [DATA_MODEL](DATA_MODEL.md).

```
Company ─┬─ User ── CustomRole
         ├─ Project ─┬─ ProjectMember ── User
         │           ├─ ProjectPhase ── Task ─┬─ TaskComment
         │           │                        └─ ProgressUpdate ── ProgressPhoto
         │           ├─ Issue · SiteReport · DelayLog · Inspection · Rfi · ChangeOrder
         │           ├─ BudgetLine · Expense · PurchaseOrder(+Lines) · RABill(+Lines)
         │           └─ Document ── DocumentVersion · ClientShare · Warranty
         ├─ Worker · Contractor · Attendance
         ├─ Material · MaterialTxn · MaterialRequest · Supplier
         ├─ Warehouse · InventoryItem · InventoryTransfer · InventoryTxn
         └─ Notification · ActivityLog · PushSubscription · RateLimit
```

Progress model (`lib/task.ts`, `lib/services.ts`): task status and progress are tied by one function; phase progress = mean of its tasks; project progress = mean of phases. Evidence chain: Project → Task → ProgressUpdate → ProgressPhoto → User + timestamp.

## 7. Mobile architecture

- **Expo Router** with two tab sets chosen by `shell` (`site` or `office`) from the profile.
- **Site shell:** native Home, Tasks, Capture, Attendance, More.
- **Office shell:** native Overview, Approvals, Projects, Tasks, More; other menu items open the web app in a `WebView` signed in via the handoff code.
- **Server-driven modules:** `/api/mobile/m/[module]` returns list/detail/action definitions (rows, badges, inputs), rendered by generic native screens. Actions post to `/api/mobile/act`.
- **Data:** TanStack Query for reads; `cachedGet` stores the last good response for offline use; the outbox handles writes.

## 8. Background and scheduled work

No queue. Four cron endpoints (`/api/cron/<job>` with `Authorization: Bearer $CRON_SECRET`): `escalate` (hourly), `digest-daily`, `digest-weekly`, `weekly-summary`. Escalations run **only** from cron. Inbound WhatsApp arrives at `/api/whatsapp/webhook` (HMAC-verified).

## 9. Deployment topology

```
 Internet ─► proxy/LB (sets X-Forwarded-For, TLS) ─► app container(s) :3100
                                                      ├─► managed Postgres (backups, PITR)
                                                      └─► private bucket (R2/S3)
 scheduler ──POST /api/cron/* ──────────────────────────┘
 mobile app ── https ───────────────────────────────────┘
```

The container applies pending migrations on start (`docker-entrypoint.sh`), exposes `/api/health` (200 only if the database answers), and runs as a non-root user. Storage and rate limits are shared, so running several instances is safe. Details: [DEPLOY](../DEPLOY.md).

## 10. Decisions on record

| # | Decision | Date |
|---|---|---|
| 1 | One Next.js backend serves web and mobile (option A over a separate API) | 2026-10 |
| 2 | Single monorepo with imported histories; `@zuari/shared` linked by `file:` dependency | 2026-10 |
| 3 | S3-compatible storage with local fallback; thumbnails generated at upload | 2026-10 |
| 4 | Rate limits and login throttling in Postgres, using the database clock | 2026-10 |
| 5 | Mobile tokens 7 days with refresh; web cookie 30 days | 2026-10 |
| 6 | Distribution: web dashboard on desktop; Android native app as a direct APK download from `/get-app`; iPhone uses the `/site` PWA in Safari. No store listings for now | 2026-11 |

## 11. Known architectural limits

- Phones upload through the server; very large or many photos still pass through app memory per request (capped at ~81 MB).
- Many list pages still query without limits; pagination is on the roadmap.
- No cache layer; dashboard and analytics recompute per request.
- Office-only screens without a native version use a web view.
- `packages/shared` schemas are enforced only on login/refresh; other mobile routes return untyped objects.
