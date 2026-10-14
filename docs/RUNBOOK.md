# ZUARI — Operations Runbook

For whoever is on call. Start with the health check, then the matching section.

## Quick facts

| | |
|---|---|
| Health | `GET /api/health` → `200 {"ok":true}`; `503` means the database is unreachable |
| Logs | Container stdout (Fly: `fly logs`; Docker: `docker logs <container>`) |
| Migrations | Applied automatically on container start; `SKIP_MIGRATIONS=1` to disable |
| Cron | `POST /api/cron/<job>` with `Authorization: Bearer $CRON_SECRET` |
| Rollback | Redeploy the previous image tag (migrations are additive; see "Bad deploy") |
| Config | Environment variables only; list in `zuari/.env.example` |

## Routine

### Deploy
1. CI is green on `main`.
2. Deploy the new image (`fly deploy`). The container runs `prisma migrate deploy`, then starts.
3. Check `/api/health` and sign in on web and on a phone.
4. Watch error tracking and logs for 15 minutes.

### Scheduled jobs
| Job | Schedule | If it didn't run |
|---|---|---|
| `escalate` | hourly | Overdue/stale items won't escalate. Run it by hand: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<app>/api/cron/escalate` |
| `digest-daily` | 08:00 IST | Run by hand |
| `digest-weekly`, `weekly-summary` | Mon 08:00 IST | Run by hand |

A `503 "Scheduled jobs are disabled"` means `CRON_SECRET` is unset on the server.

### Backups
- Database: managed provider backups + `scripts/backup-db.sh` copied to a second location.
- Files: bucket versioning.
- **Restore drill (do it once, then quarterly):** create a blank database, `gunzip -c backup.sql.gz | psql <blank-url>`, point a staging app at it, sign in and open a project with photos.

### Rotating a secret
See [SECURITY.md](SECURITY.md#secret-rotation).

### Adding a user to a company / unlocking someone
- Add or reset: Team page (Director/PM). A reset prints a temporary password and also clears their login throttling.
- Self-service: forgot-password link (needs email configured; otherwise the link is printed in the server log).

## Incidents

### Site is down / `503` on health
1. Is the database reachable? Check the provider status and connection limits (too many connections is the usual cause when scaling instances; use the pooled URL).
2. Check recent deploys; roll back if it started after one.
3. Check disk or memory on the host.

### Users can't sign in
- One user: probably throttled. Wait for the window (15 min) or reset their password in Team (clears the limits).
- Many users: check `AUTH_SECRET` didn't change (a change signs everyone out), the database is up, and `X-Forwarded-For` is being set. If the proxy doesn't set it, everyone shares one "unknown" address and the per-address limit (20 failures / 15 min) can block a whole office after a few typos.
- Mobile only: confirm the app's `EXPO_PUBLIC_API_URL` and that the TLS certificate is valid.

### Photos or documents don't load (404 / broken images)
1. Is it one file? The row may exist but the object doesn't (check the bucket key from `storageKey`).
2. Is it all of them? Check the `S3_*` variables and key permissions, then the bucket region/endpoint.
3. If the app was switched to a bucket but old files are still on local disk, run `npm run storage:migrate`.
4. Thumbnails missing is not an error: the original is served instead. They're created at upload only; `storage:migrate` creates them for old photos.

### Uploads fail from phones
- `413`: body over ~81 MB; the user is sending too many large photos. The app compresses to 1600px, so check it's current.
- Timeouts on weak signal: the item stays in the phone's outbox and retries. Nothing is lost unless the user signs out (which clears the queue).
- Memory pressure on the server during many parallel uploads: scale up or out; longer term, move to presigned direct uploads (roadmap #14).

### Items stuck in a phone's "waiting" list
They retry on reconnect, foreground and every 30 s. A permanently failing item shows a failed state; usual causes are a deleted project/task or lost permission. The user can discard it and re-submit.

### Emails/WhatsApp/push not arriving
- Email: with no `RESEND_API_KEY`, messages are printed to the server log instead of sent.
- WhatsApp: free-form messages only deliver inside the 24-hour window; otherwise an approved template is required. Inbound needs the webhook URL and `WHATSAPP_APP_SECRET` to match Meta's.
- Web push: needs HTTPS and VAPID keys; users must have enabled it in Profile.

### Ask ZUARI says "asked a lot of questions"
20 per user per hour, stored in the `RateLimit` table (`ask:<userId>`). Delete that row to reset: `DELETE FROM "RateLimit" WHERE key = 'ask:<userId>';`.

### Suspected cross-company data exposure
Treat as a security incident: take the affected route offline, follow [SECURITY.md](SECURITY.md#incident-response-short-form), and add a test that reproduces it.

## Bad deploy

1. Redeploy the previous image.
2. Migrations already applied stay applied. They are written to be additive, so the previous code should still run; if a migration was destructive, restore from backup instead.
3. Write down what happened and fix forward with a test.

## Database housekeeping

- `RateLimit` rows expire by themselves and are swept opportunistically; to clear by hand: `DELETE FROM "RateLimit" WHERE "resetAt" < now();`.
- Check long-running queries and connection counts if pages slow down. Many list pages are unbounded today (roadmap #9); a company with a very large table is the usual cause.

## Useful commands

```bash
# local stack
cd zuari && npm run db:up && npm run dev
# open a DB shell (local)
docker exec -it zuari-postgres psql -U zuari
# run a cron job by hand
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://<app>/api/cron/escalate
# check what migrations are applied
cd zuari && npx prisma migrate status
# dump the database
DATABASE_URL=… ./scripts/backup-db.sh backups
```
