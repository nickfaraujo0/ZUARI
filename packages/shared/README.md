# @zuari/shared

TypeScript-source package used by both apps (`zuari/` web + API, `mobile/` ZUARI Site).

- `@zuari/shared/enums` – role/status/priority constants, mirrored from `zuari/prisma/schema.prisma`
- `@zuari/shared/permissions` – capability catalogue and per-role defaults
- `@zuari/shared/api` – Zod schemas + inferred types for `/api/mobile/*`

## Using it

Linked via `file:` dependency (`npm install ../packages/shared` in each app). After editing, no build step is needed.
Web: `transpilePackages` + `turbopack.root` in `next.config.ts`. Mobile: `metro.config.js` watches this folder.

## Checks

```bash
npm run typecheck      # tsc
npm run check:prisma   # fails if enums drift from the Prisma schema
```

When you add a Prisma enum value, update `src/enums.ts`. When you change a `/api/mobile/*` response, change the
schema in `src/api.ts` first, then fix whichever side stops compiling.
