# Contributing to ZUARI

## Setup

Prerequisites: Node 24, Docker, Git. For mobile: Xcode (iOS simulator) or Android Studio, and optionally the [Maestro](https://maestro.mobile.dev) CLI.

```bash
git clone <repo> && cd ZUARI
(cd packages/shared && npm install)
cd zuari && cp .env.example .env            # set AUTH_SECRET: openssl rand -hex 32
npm install && npm run db:up && npx prisma migrate deploy && npm run db:seed
npm run dev                                  # http://localhost:3100
cd ../mobile && npm install && npx expo start
```

Demo sign-ins use password `zuari-demo-2026` (see [`zuari/README.md`](zuari/README.md)). Real phone: `EXPO_PUBLIC_API_URL=http://<your-mac-ip>:3100 npx expo start`.

`zuari/node_modules/@zuari/shared` and `mobile/node_modules/@zuari/shared` are symlinks to `packages/shared`. After a fresh clone, run `npm install` in each app so they exist.

## Read before changing framework code

Next.js 16 and Expo 57 differ from older versions you may know. Each app's `AGENTS.md` says where the current docs are (`zuari/node_modules/next/dist/docs/`, https://docs.expo.dev/llms.txt). Use `npx expo install <pkg>` for Expo packages, never plain `npm install`.

## Branches and commits

- Branch from `main`: `feature/<short-name>`, `fix/<short-name>`.
- Small, focused commits in the imperative: "Add RFI close action", not "changes".
- One logical change per pull request. Include a migration with the code that needs it.
- Don't commit `.env`, uploads, build output or keys (the root `.gitignore` covers them).

## Pull request checklist

- [ ] `npm run typecheck`, `npm run lint`, `npm test` pass in `zuari/`
- [ ] `npx tsc --noEmit` and `npx expo lint` pass in `mobile/`; `npm test` passes in `packages/shared/`
- [ ] New behaviour has a test (see [docs/TESTING.md](docs/TESTING.md))
- [ ] Anything that reads company data goes through a scope helper in `src/lib/access.ts`
- [ ] Any new action checks its capability (`assertCap`) and project access
- [ ] A changed `/api/mobile/*` response is changed in `packages/shared/src/api.ts` first
- [ ] A schema change has a migration (`npx prisma migrate dev --name …`) and, for shared enums, an update to `packages/shared/src/enums.ts`
- [ ] User-facing text added to Site screens has a translation key or an agreed English fallback
- [ ] [CHANGELOG.md](CHANGELOG.md) updated for anything users or operators will notice
- [ ] Docs updated if behaviour, env vars or setup changed

## Code conventions

- TypeScript strict; avoid `any`. Validate input with Zod at the boundary.
- Server code that must never reach the client imports `"server-only"`.
- Mutations are server actions in `src/actions/<module>.ts`; reads are helpers in `src/lib/`. Keep pages thin.
- Match the surrounding style (the codebase favours compact, dense functions with a short comment on *why*).
- Don't add a dependency for something a few lines or an existing dependency covers.
- Never trust the client: file types by bytes, roles and capabilities on the server, ids re-checked against scope.
- Mobile: large touch targets, minimal typing, never lose a capture. Anything that writes must work through the outbox.
- Times are IST for users, UTC in the database. Money is rupees.

## Adding things

| To add | Do this |
|---|---|
| A capability | Add to `CAPABILITIES` in `packages/shared/src/permissions.ts`, decide the role defaults, guard the action with `assertCap`, add to `access.test.ts` |
| A web page | Under `zuari/src/app/(app)/…`; gate with `requireManagerPage(u, cap)` or `hasCap`; add to `src/lib/nav-data.ts`; make sure `e2e/smoke.mjs` will load it |
| A mobile list/detail screen for office users | Add a module in `src/lib/mobile-modules.ts` (server-driven), no app release needed |
| A mobile approval action | Add to the allow-list in `/api/mobile/act` pointing at the existing server action |
| A cron job | Add a branch in `/api/cron/[job]`, document the schedule in `DEPLOY.md` |
| A stored file type | Extend the whitelist in `lib/storage.ts` with a magic-byte check and a test |

## Releasing

See [DEPLOY.md](DEPLOY.md). Web: merge to `main`, CI builds the image, deploy; migrations run on start. Mobile: `eas build --profile preview|production`; OTA updates only for JS-compatible changes.

## Getting help

Start with [docs/README.md](docs/README.md). If something there is wrong or missing, fix it in the same pull request.
