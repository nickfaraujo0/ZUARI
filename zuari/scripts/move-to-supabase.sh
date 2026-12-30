#!/usr/bin/env bash
# Moves ZUARI from the local database and uploads folder to Supabase (database + Storage).
# 1. Fill in the SUPABASE_* lines in zuari/.env and create a private Storage bucket named "zuari-files".
# 2. Run from the zuari folder:  bash scripts/move-to-supabase.sh
# The local database is only read, never changed. Switching the app over is a separate step.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
for v in SUPABASE_DATABASE_URL SUPABASE_DIRECT_URL SUPABASE_S3_ENDPOINT SUPABASE_S3_REGION SUPABASE_S3_ACCESS_KEY_ID SUPABASE_S3_SECRET_ACCESS_KEY; do
  [ -n "${!v:-}" ] || { echo "Missing $v in .env"; exit 1; }
done

echo "1/3 Creating the tables in Supabase…"
DATABASE_URL="$SUPABASE_DIRECT_URL" DIRECT_URL="$SUPABASE_DIRECT_URL" npx prisma migrate deploy

echo "2/3 Copying the data…"
count=$(docker exec -i zuari-postgres psql "$SUPABASE_DIRECT_URL" -tAc 'select count(*) from "Company"')
if [ "$count" != "0" ]; then echo "Supabase already has data ($count companies). Not copying again."; else
  { echo "SET session_replication_role = replica;"
    docker exec zuari-postgres pg_dump -U zuari -d zuari --data-only --no-owner --no-privileges --exclude-table=_prisma_migrations
    echo "SET session_replication_role = DEFAULT;"
  } | docker exec -i zuari-postgres psql "$SUPABASE_DIRECT_URL" -v ON_ERROR_STOP=1 -q
fi
for t in Company User Project Worker Attendance; do
  printf "  %-11s local %-6s supabase %s\n" "$t" \
    "$(docker exec zuari-postgres psql -U zuari -d zuari -tAc "select count(*) from \"$t\"")" \
    "$(docker exec -i zuari-postgres psql "$SUPABASE_DIRECT_URL" -tAc "select count(*) from \"$t\"")"
done

echo "3/3 Copying photos and files…"
S3_BUCKET=zuari-files S3_ENDPOINT="$SUPABASE_S3_ENDPOINT" S3_REGION="$SUPABASE_S3_REGION" \
S3_ACCESS_KEY_ID="$SUPABASE_S3_ACCESS_KEY_ID" S3_SECRET_ACCESS_KEY="$SUPABASE_S3_SECRET_ACCESS_KEY" \
  npx tsx scripts/upload-files-to-s3.mts

echo "Done. Supabase now has a copy of everything. Nothing has been switched yet."

# Supabase exposes the public schema through its Data API. Row-level security with no policies blocks that API,
# while the app (connecting as the table owner) is unaffected. Re-run this line after migrations add tables.
docker exec -i zuari-postgres psql "$SUPABASE_DIRECT_URL" -q -c "do \$\$ declare t text; begin for t in select tablename from pg_tables where schemaname='public' loop execute format('alter table public.%I enable row level security', t); end loop; end \$\$;"
echo "Tables locked against Supabase's public API."
