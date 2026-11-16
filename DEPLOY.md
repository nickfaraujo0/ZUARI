# Deploying ZUARI

One container (`Dockerfile`) serves the web app and the API the mobile app calls. It needs three things from outside: **Postgres**, **a file bucket**, and **HTTPS**.

## What to create

| Need | Good options | Notes |
|---|---|---|
| Postgres 16 | Neon, Supabase, AWS RDS, or the `db` service in `docker-compose.prod.yml` | Turn on automatic backups and point-in-time recovery. Use the pooled connection string if the host offers one. |
| File bucket (S3-compatible) | Cloudflare R2, AWS S3, Backblaze B2 | Keep it **private**. The app serves files itself after checking who may see them. Turn on versioning. |
| App host | Fly.io (`fly.toml` included), Railway, Render, any Docker host | Run **one or more** instances; storage and rate limits are shared, so scaling out is safe. Must sit behind a proxy that sets `X-Forwarded-For`. |
| Scheduled jobs | GitHub Actions cron, Fly scheduled machines, any cron | See "Scheduled jobs" below. Nothing escalates without them. |

## Environment variables

Copy `zuari/.env.example`. Required in production:

- `DATABASE_URL`
- `AUTH_SECRET` (32+ random characters: `openssl rand -hex 32`). Changing it signs everyone out.
- `APP_URL` (public https address, used in emailed links)
- `S3_BUCKET`, `S3_ENDPOINT` (R2/B2), `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- `CRON_SECRET`
- Optional features: `RESEND_API_KEY` + `MAIL_FROM`, `VAPID_*`, `WHATSAPP_*`, `ANTHROPIC_API_KEY`

Do not set `AUTH_INSECURE_COOKIES` in production.

## First deploy (Fly.io example)

```bash
fly launch --no-deploy --copy-config          # accepts fly.toml, creates the app
fly secrets set DATABASE_URL=... AUTH_SECRET=$(openssl rand -hex 32) APP_URL=https://<app>.fly.dev \
  S3_BUCKET=... S3_ENDPOINT=... S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... CRON_SECRET=$(openssl rand -hex 24)
fly deploy
```

The container applies pending database migrations on start (`docker-entrypoint.sh`). Set `SKIP_MIGRATIONS=1` if you run `prisma migrate deploy` from CI instead. Check `https://<app>/api/health`.

Self-hosting on one machine instead: `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`.

## Move existing local photos to the bucket

```bash
cd zuari
S3_BUCKET=... S3_ENDPOINT=... S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... npm run storage:migrate
```

It copies `UPLOAD_DIR` to the bucket under the same keys and creates thumbnails. Re-running is safe. Switch the app over by setting the `S3_*` variables, then keep the old folder for a week.

## Scheduled jobs

`POST https://<app>/api/cron/<job>` with header `Authorization: Bearer $CRON_SECRET`:

| Job | When |
|---|---|
| `escalate` | hourly |
| `digest-daily` | 08:00 IST daily |
| `digest-weekly` | Monday 08:00 IST |
| `weekly-summary` | Monday 08:00 IST |

## Backups

- Database: the host's automatic backups, plus `scripts/backup-db.sh` for a copy you hold.
- Files: bucket versioning, plus an occasional copy to a second bucket or account.
- Test a restore once before you rely on it.

## Mobile app releases

Current plan: **Android** installs a downloaded APK, **iPhone** uses Safari. No store accounts needed.

**Replace the placeholder URLs** in `mobile/eas.json` (`staging.zuari.example.com`, `app.zuari.example.com`) with your real https addresses first. A release build refuses to start if the address is not https.

### Android APK (download from the website)

```bash
cd mobile
npx eas login                                        # free Expo account
npx eas build --profile apk --platform android       # production server URL, APK output
```

1. Download the `.apk` from the build page and upload it somewhere public, e.g. your bucket (`zuari-site-<version>.apk`).
2. Set `ANDROID_APK_URL` (and `ANDROID_APK_VERSION`) on the web server and redeploy. The button appears on `https://<app>/get-app`.
3. Share `https://<app>/get-app` with site teams. Android asks them to allow installs from Chrome/Files once.

Keep the same EAS project so every APK is signed with the same key; otherwise phones refuse the update and users must uninstall first (losing anything still queued). Updates are manual: publish a new file and tell users. JS-only fixes can go over the air with `npx eas update --channel production`.

`--profile preview` builds the same APK against the staging URL for testers.

### iPhone (Safari)

Nothing to build. Users open `https://<app>/get-app` (or `/site`) in **Safari**, tap Share, then Add to Home Screen. HTTPS is required. Web push works on iOS 16.4+ from the home-screen app once `VAPID_*` keys are set.

### Later: store listings

`--profile production` + `npx eas submit` once you have Google Play and Apple Developer accounts.

## CI

`.github/workflows/ci.yml` runs on every push and pull request: shared tests, web typecheck/lint/tests/build against a Postgres service, mobile typecheck/lint/bundle, and a Docker build that starts the container and waits for `/api/health`. The browser acceptance run (`e2e`) is manual or on `main`, and does not block merges yet.

## Mobile tests (Maestro)

With the server running on seeded data and the app installed on a simulator:

```bash
cd mobile && maestro test .maestro
```
