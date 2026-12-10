#!/usr/bin/env bash
# Apply the migration to a throwaway database on a plain Postgres and run the
# RLS/RPC tests. Usage: PGHOST=... PGPORT=... PGUSER=... supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${TEST_DB:-renwire_test}"
dropdb --if-exists "$DB" >/dev/null
createdb "$DB"
psql -d "$DB" -v ON_ERROR_STOP=1 -q -f tests/00_vanilla_postgres_auth_stub.sql
for f in migrations/*.sql; do psql -d "$DB" -v ON_ERROR_STOP=1 -q -f "$f"; done
psql -d "$DB" -v ON_ERROR_STOP=1 -q -At -f tests/rls_and_rpc.test.sql | grep -E "PASSED" || exit 1
dropdb "$DB"
