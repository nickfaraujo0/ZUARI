# ZUARI — API Reference

The mobile app talks to the Next.js server over `/api/mobile/*`. The web app mostly uses server actions (not a public API). Schemas live in [`packages/shared/src/api.ts`](../packages/shared/src/api.ts) and are the source of truth; this page is the map.

**Conventions**
- Base URL: `EXPO_PUBLIC_API_URL` (https in release builds).
- Auth: `Authorization: Bearer <token>` from login. A browser cookie also works but is not used by the app.
- Bodies: JSON, except capture endpoints which are `multipart/form-data`.
- Errors: `{ "error": "message" }` with an HTTP status. `401` = sign in again (the app signs out). `400` = validation or permission message safe to show. `413` = upload too large.
- Responses are `Cache-Control: no-store` where they carry tokens.

## Authentication

| Method & path | Auth | Request | Response |
|---|---|---|---|
| `POST /api/mobile/login` | none | `{ email, password }` | `{ token, user, shell, menu }` (token valid 7 days) |
| `POST /api/mobile/refresh` | bearer | none | `{ token }` (new 7-day token; 401 if revoked/expired) |
| `GET /api/mobile/me` | bearer | none | `{ user, shell, menu }` |
| `POST /api/mobile/handoff` | bearer | none | `{ code }` (60-second single-purpose code) |
| `GET /api/mobile/handoff?code=&next=` | code | query | Sets the web session cookie, redirects to a same-site path |

Login is throttled (per account+address, per account, per address). A blocked attempt returns `401` with "Too many failed attempts. Try again in N minutes."

`shell` is `"site"` (supervisor, engineer, contractor) or `"office"` (director, manager, accountant) and selects which tabs the app shows. `menu` is the Command Center navigation filtered by the user's capabilities.

## Site screens

| Method & path | Purpose | Response |
|---|---|---|
| `GET /api/mobile/home` | Home: projects with progress, today's tasks, counts, unread | `Home` |
| `GET /api/mobile/tasks?show=active\|done` | Task list | `{ tasks: Task[] }` |
| `GET /api/mobile/capture-context` | Projects, their tasks (with quantity info) and location suggestions for the capture forms | `CaptureContext` |
| `GET /api/mobile/attendance?project=<id>` | Workers and existing marks for the date | `Attendance` |

## Capture (idempotent writes)

`POST /api/mobile/capture/{progress|issue|update|attendance}` — multipart. Runs the same server action as the web form.

| Field | Notes |
|---|---|
| `clientId` | Client-generated id. A repeat with the same id is ignored, so retries never duplicate. |
| `projectId`, `taskId?` | Target |
| `photos` (repeat) | JPEG/PNG/WebP, ≤ 10 MB each, ≤ 8 per request; request body ≤ ~81 MB or `413` |
| `note`, `title`, `severity`, `block`, `floor`, `area`, `quantity`, … | Per kind; see `src/actions/capture.ts` |

Success: `{ ok: true, message? }`. Failure: `{ error }` with `400`.

## Server-driven module screens

Lets the app render new list/detail screens without an app update.

| Method & path | Response |
|---|---|
| `GET /api/mobile/overview` | Office overview: stats, waiting-on-me rows, projects with budget used |
| `GET /api/mobile/m/{module}?filter=` | `ModuleList`: title, filters, rows (title/subtitle/value/badge), `canOpen` |
| `GET /api/mobile/m/{module}/{id}` | `Detail`: sections (fields/text/rows) and `actions` the caller may run |

Modules: `projects`, `tasks`, `procurement`, `expenses`, `bills`, `change-orders`, `rfis`, `issues`, `budget`, `materials`, `inventory`, `documents`.

`POST /api/mobile/act` — body `{ action, id, values? }`. Allow-listed actions, each running the web server action with identical permission checks:

`approvePO` · `approveExpense` · `payExpense` · `certifyBill` · `reopenBill` · `invoiceBill` · `decideChangeOrder` · `answerRfi` · `setRfiClosed`

Response `{ ok: true, message? }`. Unknown action → `400 "Unknown action."`.

## Files

| Path | Auth | Notes |
|---|---|---|
| `GET /api/photos/{id}` | session or bearer | Original. Checked with `photoScope`. Immutable private cache. |
| `GET /api/photos/{id}?size=thumb` | same | 800px WebP; falls back to the original for older photos |
| `GET /api/documents/{versionId}` | same | Checked with `docScope` (audience). PDFs/images inline, Office files download |
| `GET /api/share/{token}/photos/{id}` | share link | Public via an unrevoked, unexpired link; only `clientVisible` photos. `?size=thumb` supported |
| `GET /api/export/{kind}` | session | CSV export; capability-gated |

## Operations and integrations

| Path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | `200 {ok:true}` if the database answers, else `503`. For load balancers. |
| `POST /api/cron/{escalate\|digest-daily\|digest-weekly\|weekly-summary}` | `Authorization: Bearer $CRON_SECRET` | Scheduled jobs. `503` if `CRON_SECRET` unset, `404` for unknown job |
| `GET/POST /api/whatsapp/webhook` | Meta verify token (GET); `X-Hub-Signature-256` HMAC (POST) | Inbound WhatsApp messages |

## Versioning and compatibility

There is no URL version yet. Rules until there is one:
- Add fields; don't remove or rename them while old app builds are in the wild.
- Change a response in `packages/shared/src/api.ts` first, then fix whichever side stops compiling.
- Release builds take weeks to reach every phone. Prefer server-driven screens for new office features.
- If a breaking change is unavoidable, add `/api/mobile/v2/...` and keep v1 for at least two app releases.

## Example

```bash
TOKEN=$(curl -s localhost:3100/api/mobile/login -H 'content-type: application/json' \
  -d '{"email":"carlos.fernandes@coastalindia.demo","password":"zuari-demo-2026"}' | jq -r .token)

curl -s localhost:3100/api/mobile/home -H "Authorization: Bearer $TOKEN" | jq .counts
curl -s -X POST localhost:3100/api/mobile/refresh -H "Authorization: Bearer $TOKEN" | jq 'keys'
```
