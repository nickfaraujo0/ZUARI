#!/bin/sh
# Apply pending database migrations, then start the server. Set SKIP_MIGRATIONS=1 to run migrations elsewhere.
set -e
if [ "$SKIP_MIGRATIONS" != "1" ]; then
  node /prisma-cli/node_modules/prisma/build/index.js migrate deploy --schema zuari/prisma/schema.prisma
fi
exec "$@"
