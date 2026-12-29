#!/bin/sh
# PostgreSQL entrypoint executes this only on a new volume.
set -eu
psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
\getenv app_password PGPASSWORD
CREATE USER rodnik PASSWORD :'app_password';
CREATE DATABASE rodnik_stage OWNER rodnik;
SQL
