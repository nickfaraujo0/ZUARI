# ZUARI — Build. Manage. Deliver.

Construction management for companies running several projects: a web **Command Center** for the office and **ZUARI Site**, a mobile app for the people on site. One backend serves both.

| Folder | What it is |
|---|---|
| [`zuari/`](zuari/README.md) | Web app and the API both clients use (Next.js 16, Prisma, Postgres) |
| [`mobile/`](mobile/README.md) | ZUARI Site, the native app (Expo, React Native) |
| [`packages/shared/`](packages/shared/README.md) | Types, enums, permissions and the API contract used by both |

Documentation index: **[docs/README.md](docs/README.md)** — [PRD](docs/PRD.md) · [Tech stack](docs/TECH_STACK.md) · [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Security](docs/SECURITY.md) · [Roadmap](docs/ROADMAP.md) · [Runbook](docs/RUNBOOK.md) · [Deploy](DEPLOY.md) · [Contributing](CONTRIBUTING.md).
Feature tour: [ZUARI_App_Overview.md](ZUARI_App_Overview.md). Product vision: [ZUARI_Complete_Project_Definition.md](ZUARI_Complete_Project_Definition.md).

## Run it locally

```bash
(cd packages/shared && npm install)
cd zuari && cp .env.example .env     # set AUTH_SECRET: openssl rand -hex 32
npm install && npm run db:up && npx prisma migrate deploy && npm run db:seed
npm run dev                          # http://localhost:3100

cd ../mobile && npm install && npx expo start
```

## Checks (also run by CI)

```bash
(cd packages/shared && npm test)     # contract, permissions, enum drift
(cd zuari && npm run typecheck && npm run lint && npm test)
(cd mobile && npx tsc --noEmit && npx expo lint)
```
