# ZUARI — Testing

## Layers

| Layer | Tool | Where | Needs |
|---|---|---|---|
| Shared contract and permissions | Vitest | `packages/shared/tests/` | nothing |
| Web unit and integration | Vitest | `zuari/tests/` | Postgres for `ratelimit` and `login` tests |
| S3 storage driver | Vitest + `s3rver` | `zuari/tests/storage-s3.test.ts` | `S3_TEST_ENDPOINT` (skipped otherwise) |
| Browser acceptance | Playwright scripts (system Chrome) | `zuari/e2e/*.mjs` | Production server + seeded DB |
| Mobile UI | Maestro | `mobile/.maestro/*.yaml` | Built app on a simulator or device + running server |
| Types and lint | `tsc`, ESLint, `expo lint` | each package | nothing |

## Run everything locally

```bash
# shared
(cd packages/shared && npm test)

# web: unit + integration
cd zuari && npm run db:up && npx prisma migrate deploy
npm run typecheck && npm run lint && npm test

# web: include the S3 driver against a mock server
mkdir -p /tmp/s3 && (npx s3rver -d /tmp/s3 -a 127.0.0.1 -p 4569 --silent &)
S3_TEST_ENDPOINT=http://127.0.0.1:4569 S3_ACCESS_KEY_ID=S3RVER S3_SECRET_ACCESS_KEY=S3RVER npm test

# mobile
cd ../mobile && npx tsc --noEmit && npx expo lint
```

## Browser acceptance (e2e)

Start a production build against seeded data, then run the scripts:

```bash
cd zuari && npm run db:seed && npm run build
AUTH_INSECURE_COOKIES=1 npm start &          # port 3100
SERVER_LOG=/path/to/server.log node e2e/extras.mjs   # password-reset test reads the server log
node e2e/smoke.mjs        # loads every page as every role (162 pages)
node e2e/workflow.mjs     # office → site → office, tenancy, role scoping
node e2e/extras.mjs       # profile, password flows, lockout, comments, offline outbox, deactivation
node e2e/modules.mjs      # settings, roles, workforce, materials→procurement→finance, documents
node e2e/roles.mjs        # custom roles end to end
node e2e/tier1.mjs  node e2e/tier2.mjs  node e2e/inventory.mjs
node e2e/offline-shell.mjs   # service worker: Site works with no network (needs build + start)
node e2e/mobile-audit.mjs    # every /site page at 390/360px: overflow, tap targets, input zoom
```

`tier1`/`tier2` need local stand-ins for weather, WhatsApp, AI and push; the environment variables are listed in `zuari/README.md`.

These scripts reset and create demo data; run them against a throwaway database, never production.

## Mobile (Maestro)

```bash
# server running on seeded data, app installed on a simulator/emulator
cd mobile && maestro test .maestro
```

Flows: `login` (wrong then right password), `report-issue` (validation, submit), `offline-queue` (airplane mode, submission is saved not lost). Override the demo credentials with `-e SITE_EMAIL=… -e SITE_PASSWORD=…`. **These have not been run on a device yet.**

## What is covered

| Risk | Test |
|---|---|
| Cross-tenant and cross-role data leaks | `access.test.ts` (scopes for all 6 role values, including the 3 retired ones), `workflow`, `modules`, `roles` e2e |
| Status/progress rules | `task.test.ts` |
| Hostile uploads | `storage.test.ts` (magic bytes, names), `storage-s3.test.ts` |
| Login brute force and lockout abuse | `login.test.ts` (pair/account/address tiers, attacker can't lock the real user out, resets unlock) |
| Rate limiter correctness | `ratelimit.test.ts` (window expiry, atomic under 25 concurrent hits) |
| API contract drift | `shared.test.ts` (schemas, permissions, Prisma enum sync) |
| Offline capture | `extras` e2e, `offline-shell` e2e, Maestro `offline-queue` |
| Every page renders for every role | `smoke` e2e |

## Known gaps

- No automated test of the real mobile app on a device (camera, background upload, low signal).
- Integrations (WhatsApp, push, email, AI, Tally) are tested against local stand-ins only.
- No load or performance tests.
- Server actions beyond access/task/storage/login are covered only through the browser scripts.
- The e2e job in CI is non-blocking until it has been green on a remote.

## Writing tests

- **Unit tests** go in `zuari/tests/<name>.test.ts`. Import code with the `@/` alias. `server-only` is stubbed. For modules that import the database or Next, `vi.mock` those (see `access.test.ts`).
- **Integration tests** that need Postgres create their own company/rows with a unique stamp and clean up in `afterAll` (see `login.test.ts`). Use `bcrypt` cost 4 for test users.
- **A new permission or scope?** Add the role × expectation to `access.test.ts` in the same change.
- **A new `/api/mobile/*` response?** Add or extend the schema in `packages/shared/src/api.ts` and a test in `shared.test.ts`.
- **A tenant-sensitive feature?** Add an e2e step proving another company gets a 404.
- Keep tests independent: no reliance on order or on rows another test created.

## CI

`.github/workflows/ci.yml` runs shared tests; web typecheck, lint, tests (with the S3 mock) and build against a Postgres service; mobile typecheck, lint and iOS+Android bundle; and a Docker build that starts the container and waits for `/api/health`. The browser acceptance job runs on `main` or manually.
