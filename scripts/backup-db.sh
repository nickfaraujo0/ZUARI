#!/bin/sh
# Dump the production database to a timestamped, compressed file. Usage:
#   DATABASE_URL=postgresql://... ./scripts/backup-db.sh [output-dir]
# Run it from cron or a scheduled job, and copy the file somewhere other than the database host (for example the
# S3 bucket:  aws s3 cp backups/zuari-*.sql.gz s3://<bucket>/db-backups/ --endpoint-url "$S3_ENDPOINT").
# A managed Postgres (Neon, Supabase, RDS) already keeps automatic backups; this is the extra copy you control.
set -eu
: "${DATABASE_URL:?set DATABASE_URL}"
dir="${1:-backups}"; mkdir -p "$dir"
out="$dir/zuari-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
pg_dump --no-owner --no-privileges "$DATABASE_URL" | gzip > "$out"
echo "$out"
