# ZUARI web app + API. Build from the repository root:   docker build -t zuari .
# Needs DATABASE_URL, AUTH_SECRET and the other variables from zuari/.env.example at run time.
FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

FROM base AS deps
COPY packages/shared/package.json packages/shared/package-lock.json packages/shared/
COPY packages/shared/src packages/shared/src
COPY zuari/package.json zuari/package-lock.json zuari/
RUN cd packages/shared && npm ci && cd ../../zuari && npm ci

FROM base AS build
COPY --from=deps /repo/packages/shared packages/shared
COPY --from=deps /repo/zuari/node_modules zuari/node_modules
COPY zuari zuari
WORKDIR /repo/zuari
RUN npx prisma generate
# The build only compiles; it never connects to the database. These values exist so config validation passes.
ENV NEXT_TELEMETRY_DISABLED=1 DATABASE_URL=postgresql://build:build@localhost:5432/build DIRECT_URL=postgresql://build:build@localhost:5432/build AUTH_SECRET=build-time-placeholder-build-time-placeholder
RUN npm run build
# A standalone Prisma CLI (with its own dependencies) so the container can apply migrations before it starts.
RUN mkdir /prisma-cli && cd /prisma-cli && npm init -y >/dev/null \
 && npm install --no-audit --no-fund "prisma@$(node -p "require('/repo/zuari/node_modules/prisma/package.json').version")"

FROM node:24-bookworm-slim AS run
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3100 HOSTNAME=0.0.0.0
COPY --from=build /repo/zuari/.next/standalone ./
COPY --from=build /repo/zuari/.next/static ./zuari/.next/static
COPY --from=build /repo/zuari/public ./zuari/public
COPY --from=build /repo/zuari/prisma ./zuari/prisma
COPY --from=build /prisma-cli /prisma-cli
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && mkdir -p /data/uploads && chown -R node:node /app /data
USER node
ENV UPLOAD_DIR=/data/uploads
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "zuari/server.js"]
