# ZUARI — Roadmap

Ordered by what unblocks real users first. Status as of 2026-10-14. Effort is rough: **S** ≤ 1 day, **M** 2–5 days, **L** 1–2 weeks.

## Now: make it deployable and safe (launch blockers)

| # | Item | Why | Effort |
|---|---|---|---|
| 1 | Create hosting: managed Postgres, private bucket, app host; set secrets | Nothing is live yet | S |
| 2 | Push the repo to a remote; get CI green (incl. Docker start check) | CI has never run | S |
| 3 | Wire the four cron jobs to a scheduler | Escalations and digests don't fire without it | S |
| 4 | Replace placeholder URLs in `mobile/eas.json`; first EAS preview build | Release builds refuse non-https | S |
| 5 | Real-bucket test of the S3 driver (R2/S3) and `storage:migrate` | Only tested against a mock | S |
| 6 | Restore drill: back up, restore into a blank database, verify | Untested backups are not backups | S |
| 7 | Run Maestro flows on a simulator and a real low-signal Android + iPhone | Camera and offline are the core promise | M |
| 8 | Sentry on web, server and mobile | No visibility into production errors | S |

## Next: scale and polish for pilot

| # | Item | Notes | Effort |
|---|---|---|---|
| 9 | Pagination and server-side filtering on unbounded list pages (tasks, issues, team, workforce, RFIs, change orders, calendar, analytics) | ~15 pages query whole tables | M |
| 10 | Cache dashboard and analytics (`use cache` / tag revalidation) | Every load runs every query | M |
| 11 | Lazy-load Leaflet, charts, pin viewer | Smaller bundles | S |
| 12 | `loading.tsx` skeletons for the remaining pages | Only 3 exist for ~70 pages | M |
| 13 | Native push notifications (`expo-notifications`, FCM/APNs) | Site users need alerts | M |
| 14 | Direct-to-bucket presigned uploads + resumable queue on mobile | Removes server memory limit; better on weak signal | L |
| 15 | Migrate remaining `/api/mobile/*` routes to `@zuari/shared` schemas | Enforces the contract end to end | M |
| 16 | Native screens for the most-used office pages (replace web-view fallbacks) | Faster, offline-capable | L |
| 17 | Native-speaker review of Hindi, Marathi, Konkani strings | Trust | S |
| 18 | Mobile `ScrollView` → `FlashList` where lists are long | Smooth scrolling | S |
| 19 | Cache expiry and size limit for `cachedGet` | Avoid stale data and unbounded storage | S |
| 20 | Slim the Docker image (< 500 MB) | Faster deploys | S |

## Later: product depth

| # | Item | Effort |
|---|---|---|
| 21 | Two-factor authentication; SSO for larger customers | M |
| 22 | Assign custom role at user creation | S |
| 23 | Inventory transfer in-transit and receive-confirmation | M |
| 24 | RFQ / quotation comparison; BOQ engine | L |
| 25 | GST computation and bank-statement import | L |
| 26 | Drawing viewer with markup (PDF.js); optional DWG conversion | L |
| 27 | Background job queue (BullMQ/Inngest) for thumbnails, PDFs, notification fan-out | M |
| 28 | Realtime dashboard updates (SSE or Postgres LISTEN/NOTIFY) | M |
| 29 | Public API / webhooks for customers' own tools | L |
| 30 | Per-company data export and deletion tools | M |
| 31 | Billing and plans | L |

## Commercial and operational (non-code)

- Decide pricing and packaging (per seat vs per project).
- Decide hosting region and data-retention policy.
- Terms of service, privacy policy, store listings, support process.
- Run each integration against a real account: WhatsApp (templates outside the 24-hour window), email domain, Tally import of a small batch.

## Scale targets to design against

| Dimension | Pilot | 12 months |
|---|---|---|
| Companies | 3 | 50 |
| Active projects per company | 5 | 30 |
| Photos per project | 5k | 100k |
| Concurrent site users | 20 | 500 |
| List page response (p95) | < 800 ms | < 800 ms |
| Capture submit (p95, 4G) | < 5 s for 4 photos | same |
