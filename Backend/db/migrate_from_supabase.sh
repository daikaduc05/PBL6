#!/usr/bin/env bash
# One-off move of each service's schema from the shared Supabase database into
# that service's own Postgres container (database per service).
#
# Run from the repository root on the server, after the *-db containers are
# up and healthy (docker compose -f docker-compose.prod.yml up -d account-db
# content-db learning-db payment-db notification-db):
#
#   SUPABASE_DB_URL='postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres' \
#     ./Backend/db/migrate_from_supabase.sh                 # all five services
#   ... ./Backend/db/migrate_from_supabase.sh payment       # or only some
#
# Use the Session Pooler URL with the postgres admin user (it can read every
# schema). The dump carries tables, data, triggers and alembic_version, so no
# Alembic command is needed afterwards.
#
# WARNING: the target schema is dropped and recreated, so anything already in
# the service's own database is replaced by what is on Supabase.
set -euo pipefail

: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL to the Supabase session pooler URL}"

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
PG_IMAGE="postgres:17-alpine"

if [ $# -eq 0 ]; then
  set -- account content learning payment notification
fi

for svc in "$@"; do
  db_container="${svc}-db"
  db_user="pbl6_${svc}"
  psql_target=(docker compose -f "$COMPOSE_FILE" exec -T "$db_container"
               psql -v ON_ERROR_STOP=1 -q -U "$db_user" -d "$svc")

  echo ">> ${svc}: dropping old schema in ${db_container}"
  "${psql_target[@]}" -c "drop schema if exists \"${svc}\" cascade;"

  echo ">> ${svc}: copying schema from Supabase"
  # Supabase installs pgcrypto in its own `extensions` schema; the new
  # databases have it in public, so strip that qualifier if it appears.
  docker run --rm "$PG_IMAGE" \
    pg_dump "$SUPABASE_DB_URL" --schema="$svc" --no-owner --no-privileges \
    | sed 's/extensions\.gen_random_uuid/gen_random_uuid/g' \
    | "${psql_target[@]}"

  echo ">> ${svc}: rows per table"
  "${psql_target[@]}" -c "analyze;" \
    -c "select relname as table, n_live_tup as rows from pg_stat_user_tables where schemaname = '${svc}' order by 1;"
done

echo "Done. Restart the services so they reconnect:"
echo "  docker compose -f ${COMPOSE_FILE} up -d --force-recreate $(printf '%s-service ' "$@")"
