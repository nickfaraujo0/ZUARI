# ZUARI — Tech Stack

Boring, proven pieces on purpose: one TypeScript codebase family, one database, one API. See [ARCHITECTURE](ARCHITECTURE.md) for how they fit together.

## At a glance

| Layer | Choice | Where |
|---|---|---|
| Language | TypeScript (strict) everywhere | all |
| Web + API | Next.js 16 (App Router, server actions, route handlers), React 19 | `zuari/` |
| Styling | Tailwind CSS 4, `clsx` + `tailwind-merge`, Lucide icons | `zuari/` |
| Database | PostgreSQL 16 | Docker locally; managed in production |
| ORM / migrations | Prisma 6 (48 models, 23 enums, SQL migrations in `prisma/migrations`) | `zuari/prisma/` |
| Mobile | Expo 57, React Native 0.86, Expo Router, React Compiler | `mobile/` |
| Mobile data | TanStack Query, AsyncStorage, `expo-secure-store`, NetInfo, FlashList | `mobile/` |
| Shared contract | `@zuari/shared`: enums, permission catalogue, Zod API schemas | `packages/shared/` |
| Validation | Zod 4 | all |
| Auth | bcrypt password hashes; signed JWT (`jose`, HS256); httpOnly cookie on web, bearer token on mobile | `zuari/src/lib/auth.ts` |
| File storage | S3-compatible bucket (R2/S3/B2/MinIO) via `@aws-sdk/client-s3`; local disk fallback | `zuari/src/lib/storage.ts` |
| Image processing | `sharp` (800px WebP thumbnails); client-side compression to ≤1600px | web + mobile |
| Rate limiting | Postgres fixed-window counters (atomic upsert, database clock) | `zuari/src/lib/ratelimit.ts` |
| Maps | Leaflet + OpenStreetMap | web |
| Notifications | `web-push` (VAPID), Resend email, WhatsApp Cloud API | server |
| AI | Anthropic Messages API (Ask ZUARI), optional | server |
| Weather | Open-Meteo | server |
| Offline | Mobile outbox + cached GETs; web service worker + IndexedDB outbox | both |
| Container | Docker (Node 24 slim, standalone Next build, non-root) | `Dockerfile` |
| Hosting (suggested) | Fly.io app + managed Postgres + R2 bucket | `fly.toml`, `DEPLOY.md` |
| Mobile builds | Expo EAS: `apk` profile for the Android download, `preview` for testers; iPhone uses the `/site` PWA | `mobile/eas.json` |
| CI | GitHub Actions | `.github/workflows/ci.yml` |

## Testing and quality

| What | Tool | Notes |
|---|---|---|
| Unit / integration (web) | Vitest 4 | task rules, access scopes, storage, rate limiter, login throttling (real Postgres) |
| S3 driver | Vitest + `s3rver` mock | optional via `S3_TEST_ENDPOINT` |
| Shared package | Vitest | contract shapes, permissions, Prisma enum drift |
| Browser acceptance | Playwright scripts in `zuari/e2e/` | smoke (162 pages), workflow, extras, modules, roles, tier1/2, inventory |
| Mobile UI | Maestro flows in `mobile/.maestro/` | login, report issue, offline queue (not yet run on a device) |
| Lint / types | ESLint 9, `tsc --noEmit`, `expo lint` | in CI |

## Key versions

Next 16.3 · React 19.2 · Prisma 6.19 · Tailwind 4 · Zod 4.6 · Expo 57 · React Native 0.86 · TanStack Query 5 · Vitest 4 · Node 24 · PostgreSQL 16.

Next.js and Expo both changed substantially in these versions. Before touching framework APIs, read the in-repo guides: `zuari/node_modules/next/dist/docs/` and https://docs.expo.dev/llms.txt (see each app's `AGENTS.md`).

## Why these choices

| Decision | Reason | Cost / trade-off |
|---|---|---|
| Next.js route handlers as the single API (not a separate service) | Mobile and web share server actions, validation and permissions; least code to keep consistent | Backend scales with the web tier; revisit if third-party integrations or heavy background work grow |
| Postgres for everything, including rate limits | One thing to operate and back up | Not a cache; high-volume counters may later move to Redis |
| Prisma | Type-safe queries, plain-SQL migrations | Raw SQL needed for atomic upserts (rate limiter) |
| JWT in cookie/bearer, user re-read each request | Instant revocation via `tokenVersion`, role changes apply immediately | One DB read per request |
| Expo / React Native | One TypeScript team, native camera and secure storage, OTA updates | Native upgrades track Expo SDK cadence |
| Shared Zod package | Wire contract defined once; a mismatch becomes a compile error | Only login/refresh use it so far; migrate remaining routes |
| S3-compatible storage | Portable between R2, S3, B2, MinIO | Phones still upload through the server (no presigned direct upload yet) |
| Server-driven mobile module screens (`/api/mobile/m/*`) | New list/detail screens without shipping an app update | Generic UI; office-only screens still fall back to a web view |

## Environment variables

Authoritative list: `zuari/.env.example`. Summary:

| Group | Variables |
|---|---|
| Core | `DATABASE_URL`, `AUTH_SECRET` (32+ chars), `APP_URL`, `CRON_SECRET` |
| Storage | `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, or `UPLOAD_DIR` for local disk |
| Email | `RESEND_API_KEY`, `MAIL_FROM` |
| Push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` |
| AI | `ANTHROPIC_API_KEY`, optional `ASK_MODEL` |
| Dev only | `AUTH_INSECURE_COOKIES=1` (plain-http testing; never in production) |
| Mobile | `EXPO_PUBLIC_API_URL` (https required in release builds; set per profile in `eas.json`) |

## Known gaps in the stack

- No error tracking or product analytics yet (Sentry / PostHog recommended).
- No background job queue; scheduled work is cron endpoints.
- No native push on mobile (`expo-notifications` not added).
- Server logs are plain; no structured logging or tracing.
- Docker image is ~1.3 GB and could be slimmed.
