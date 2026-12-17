#!/bin/sh
# Runs once, the first time a service's Postgres container starts on an empty
# volume (docker-entrypoint-initdb.d). Each service has its own database
# server; inside it we keep a schema named after the service (account,
# content, ...) because every model and Alembic env.py is schema-qualified.
#
# POSTGRES_DB is the service name and POSTGRES_USER its owner, both set per
# container in docker-compose.
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<EOSQL
create extension if not exists pgcrypto;
create schema if not exists "$POSTGRES_DB";
alter role "$POSTGRES_USER" set search_path = "$POSTGRES_DB", public;
EOSQL
