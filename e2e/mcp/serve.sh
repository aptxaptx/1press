#!/usr/bin/env bash
# Start the Rust MCP service for e2e on a fresh database with every migration and the fixture seed.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
admin="${TEST_DATABASE_ADMIN_URL:-postgres://postgres@127.0.0.1:54322/postgres}"
db="onepress_mcp_e2e"
base="${admin%/*}"
psql "$admin" -qAtc "drop database if exists $db with (force)" -c "create database $db" >/dev/null
url="$base/$db"
{
  cat "$root/packages/db/local/supabase_shim.sql"
  for f in $(ls "$root"/packages/db/migrations/*.sql | sort); do cat "$f"; echo; done
  cat "$root/services/mcp/tests/fixtures/seed.sql"
} | psql "$url" -q -v ON_ERROR_STOP=1 >/dev/null
export DATABASE_URL="$url" PORT="${MCP_E2E_PORT:-3012}" PUBLIC_URL="http://127.0.0.1:${MCP_E2E_PORT:-3012}" SITE_URL="http://127.0.0.1:${MCP_E2E_WEB_PORT:-3002}" OAUTH_SHARED_SECRET=e2e-oauth-secret API_KEY_PEPPER=e2e-pepper PULL_FLUSH_MS=100 LOG_FORMAT=pretty RUST_LOG=warn
exec cargo run --quiet --manifest-path "$root/services/mcp/Cargo.toml" --bin onepress-mcp
