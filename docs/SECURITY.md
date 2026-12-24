# ZUARI — Security

## Reporting a problem
Email the project owner privately; don't open a public issue. Include steps to reproduce and which account or company was affected. (Replace this section with a real security contact before launch.)

## What is protected and how

| Concern | Control | Where |
|---|---|---|
| Tenant isolation | `companyId` on every company-owned row; scope helpers add it to every query; pages 404 rather than reveal another tenant | `src/lib/access.ts`; e2e `workflow`, `modules` |
| Role visibility | Directors/Accountants whole company; Site Engineers by project membership. Only Director, Site Engineer and Accountant can be assigned; accounts with a retired role can't be reactivated | `access.ts`; unit tests `tests/access.test.ts` |
| Permissions | Fixed capability catalogue; server action re-checks every time; custom roles (switched off for now) replace defaults | `@zuari/shared/permissions`, `assertCap` |
| Passwords | bcrypt cost 11; unknown emails still hash (no user enumeration by timing) | `lib/auth.ts`, `lib/login.ts` |
| Brute force | Failures counted per account+address (5/15 min), per account (30/h), per address (20/15 min), in Postgres | `lib/login.ts`, `lib/ratelimit.ts` |
| Sessions | httpOnly, `sameSite=lax`, `secure` in production cookie (30 d); mobile bearer 7 d with refresh; `tokenVersion` revocation; user row re-read each request | `lib/auth.ts` |
| Reset links | Single use, hashed at rest, 1 hour; same answer whether or not the email exists | `actions/auth.ts` |
| Uploads | Type by magic bytes (never client MIME/filename); size checked from header then per file; filename sanitised; path traversal guarded | `lib/storage.ts`; `tests/storage.test.ts` |
| File access | Never public; every read is permission-checked; `nosniff`; private cache headers; share links revocable and expiring | `/api/photos`, `/api/documents`, `/api/share` |
| Webhooks | WhatsApp POST verified with HMAC `X-Hub-Signature-256`; GET with verify token | `/api/whatsapp/webhook` |
| Cron | Requires `Authorization: Bearer $CRON_SECRET`; disabled if unset | `/api/cron/[job]` |
| Open redirects | Handoff `next` must match a same-site path pattern | `/api/mobile/handoff` |
| AI data exposure | Ask ZUARI builds its context only from what the asking user may see | `lib/ask.ts` |
| CSRF | Cookie is `sameSite=lax`; bearer tokens are never sent automatically by browsers; Next server actions enforce origin checks | framework + design |
| Secrets | `.env*` git-ignored; `AUTH_SECRET` ≥ 32 chars enforced at runtime | `.gitignore`, `lib/auth.ts` |
| Mobile transport | Release builds throw at launch unless the API URL is https | `mobile/src/lib/config.ts` |
| Container | Non-root user; health check; secrets via environment, not baked into the image | `Dockerfile` |

## Known gaps (accept or fix before wider launch)

| Gap | Risk | Suggested fix |
|---|---|---|
| No two-factor authentication | Account takeover from a leaked password | TOTP for Directors first |
| Throttling trusts the first `X-Forwarded-For` | If the app is reachable without a trusted proxy, an attacker can spoof addresses and dodge the per-address and per-pair limits (the per-account limit still holds) | Deploy only behind a proxy that overwrites the header; or take the address from the platform's trusted header |
| Session length: 30 days on web | Stolen laptop/cookie stays valid | Shorten, or add idle timeout |
| No audit log of logins or permission changes beyond `ActivityLog` | Hard to investigate incidents | Add security events table |
| Photos in a bucket are not scanned | Malicious file content | Keep `nosniff`; consider AV scanning for documents |
| No rate limit on other endpoints (capture, search, export) | Abuse or cost | Reuse `hit()` per user/route |
| No CSP or other security headers configured | XSS blast radius | Add headers in `next.config.ts` |
| Dependencies not scanned | Known CVEs | Enable Dependabot / `npm audit` in CI |
| Secrets rotation procedure undefined | Slow response to a leak | Document and rehearse (see below) |
| Integrations verified only against stand-ins | Signature/format surprises | Test with real accounts |

## Operational checklist before going live

- [ ] `AUTH_SECRET`, `CRON_SECRET`, bucket keys, database password: unique, random, stored in the host's secret store
- [ ] `AUTH_INSECURE_COOKIES` **unset**
- [ ] HTTPS everywhere; proxy sets `X-Forwarded-For`
- [ ] Bucket **private**, versioning on, least-privilege key limited to that bucket
- [ ] Database not publicly reachable (or IP-restricted); backups on and **restore tested**
- [ ] Default demo accounts and the seed password removed from the production database
- [ ] Error tracking enabled; alert on 5xx rate and `/api/health` failures
- [ ] Security headers/CSP added
- [ ] Dependabot or equivalent on

## Secret rotation

| Secret | Effect of rotating | Steps |
|---|---|---|
| `AUTH_SECRET` | Signs everyone out (web and mobile) | Set new value, redeploy, users sign in again |
| `CRON_SECRET` | Scheduler calls fail until updated | Update the host and the scheduler together |
| Bucket keys | Uploads/downloads fail until updated | Create new key, update env, redeploy, delete old key |
| Database password | App can't connect until updated | Change in DB and host secrets together, redeploy |
| `WHATSAPP_APP_SECRET` / `VAPID_*` | Webhook rejects / push subscriptions invalid | Update with Meta / re-subscribe browsers |

To force-revoke one user: deactivate them or reset their password (both bump `tokenVersion`).

## Incident response (short form)

1. **Contain:** rotate the affected secret; deactivate affected users; if a tenant boundary is in doubt, take the app offline.
2. **Assess:** which company, which data, which time window (activity log, host logs).
3. **Fix** the cause and add a test (tenant-isolation tests live in `e2e/` and `tests/access.test.ts`).
4. **Notify** affected customers promptly and plainly.
5. **Write a blameless post-mortem** and add the follow-ups to the roadmap.

## Privacy notes

- Personal data held: names, emails, phone numbers (used to match WhatsApp senders), photos of sites and sometimes people, attendance.
- Ask ZUARI sends a user's permitted project data to the configured AI provider. Disclose this to customers, and leave `ANTHROPIC_API_KEY` unset to disable it.
- WhatsApp messages pass through Meta; push through browser vendors; email through Resend.
- Define a retention policy and a per-company export/delete process before onboarding customers (roadmap item 30).
