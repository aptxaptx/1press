#!/usr/bin/env bash
# Self-check loop (CLAUDE.md section 36). Prints PASS, FAIL or SKIP per step; exits non-zero on any FAIL.
# Options: CHECK_SKIP="4 5 7" skips steps by number; BASE_URL for e2e (default http://localhost:3000).
set -u
cd "$(dirname "$0")/.."
export PATH="$PWD/.bin/pnpm/bin:$PATH"
BASE_URL="${BASE_URL:-http://localhost:3000}"
SKIP=" ${CHECK_SKIP:-} "
LOG_DIR=logs/check
mkdir -p "$LOG_DIR"
fails=0
results=()

record() { results+=("$(printf '%-5s %s' "$1" "$2")"); [ "$1" = FAIL ] && fails=$((fails + 1)); printf '%-5s %s\n' "$1" "$2"; }
skipped() { [[ "$SKIP" == *" $1 "* ]]; }
run() { # run <step> <name> <command...>
  local n="$1" name="$2"; shift 2
  local log="$LOG_DIR/$n-$(printf '%s' "$name" | tr -cs 'a-zA-Z0-9' '-' | sed 's/-*$//').log"
  if skipped "$n"; then record SKIP "$n $name (CHECK_SKIP)"; return; fi
  if "$@" > "$log" 2>&1; then record PASS "$n $name"; else record FAIL "$n $name (see $log)"; fi
}
server_up() { curl -s -o /dev/null --max-time 5 "$BASE_URL" ; }

# Lane-owned paths: unformatted files there are reported, not failed, until the lane formats them (section 41).
LANE_PATHS='^(apps/workers|packages/tools|packages/community|e2e/community|apps/web/app/(u|api|press|r|dna|benchmark|tools|learn|glossary|check|systems|creators|studio|weekly|collections)/|apps/web/lib/(community|press|tools)|packages/taste/(src|test)/press|services/)'
format_main() {
  local all main
  all=$(./node_modules/.bin/prettier --list-different . 2>/dev/null || true)
  main=$(printf '%s\n' "$all" | grep -vE "$LANE_PATHS" | grep -v '^$' || true)
  lane=$(printf '%s\n' "$all" | grep -E "$LANE_PATHS" | grep -c . || true)
  [ "${lane:-0}" -gt 0 ] && echo "note: $lane lane-owned files need prettier --write by their lane"
  if [ -n "$main" ]; then echo "$main"; return 1; fi
}

# 1. Types, lint, format, Rust
run 1 "typecheck" pnpm typecheck
run 1 "lint + no-tailwind" pnpm lint
run 1 "prettier" format_main
if command -v cargo > /dev/null && [ -f services/mcp/Cargo.toml ]; then
  run 1 "cargo fmt" cargo fmt --manifest-path services/mcp/Cargo.toml -- --check
  run 1 "cargo clippy" cargo clippy --manifest-path services/mcp/Cargo.toml --all-targets -- -D warnings
  run 1 "cargo test" cargo test --manifest-path services/mcp/Cargo.toml
  run 1 "search golden set (precision@10, zero-result rate)" cargo test --manifest-path services/mcp/Cargo.toml --test golden -- --nocapture
else
  record SKIP "1 rust (cargo or services/mcp missing)"
fi

# 2 + 3. Unit tests (vitest) and DB migrations + RLS on a fresh local database per test file
db_up() { (exec 3<> /dev/tcp/127.0.0.1/54322) 2> /dev/null || bash scripts/pg.sh start > /dev/null 2>&1; }
if db_up; then
  run 2 "vitest (all packages, includes 3)" pnpm test
  record PASS "3 migrations + RLS run inside step 2 (packages/db, fresh database per file)"
else
  run 2 "vitest without database" pnpm --filter '!@1press/db' test
  record FAIL "3 local Postgres unavailable (scripts/pg.sh start)"
fi

# 4-6. Playwright journeys, screenshots, axe (needs the dev server)
if server_up; then
  run 4 "playwright e2e + axe (6)" bash -c "cd e2e && E2E_BASE_URL=$BASE_URL npx playwright test"
  if skipped 5; then record SKIP "5 screenshots (CHECK_SKIP)"; else
    pages=$(cat docs/CHECK_PAGES 2>/dev/null || echo "/ /dev/ui")
    run 5 "screenshots 390/768/1440 light+dark -> .cache/shots" bash -c "cd e2e && BASE_URL=$BASE_URL node shots.mjs ../.cache/shots $pages"
  fi
else
  record SKIP "4-6 e2e, screenshots, axe: no server at $BASE_URL"
fi

# 7. Lighthouse budgets
if skipped 7; then record SKIP "7 lighthouse (CHECK_SKIP)"
elif [ -f scripts/lighthouse.mjs ] && curl -s -o /dev/null --max-time 5 "${PROD_URL:-http://localhost:3100}"; then
  # Budgets only mean something on a production build (next build && next start -p 3100).
  run 7 "lighthouse budgets" node scripts/lighthouse.mjs "${PROD_URL:-http://localhost:3100}"
else record SKIP "7 lighthouse: no production build at ${PROD_URL:-http://localhost:3100}"; fi

# 8. Production build, no user-facing warnings
build() {
  (cd apps/web && NEXT_DIST_DIR=.next-build ./node_modules/.bin/next build) > "$LOG_DIR/8-build.out" 2>&1 || { cat "$LOG_DIR/8-build.out"; return 1; }
  if grep -iE '^\s*(⚠|warn)' "$LOG_DIR/8-build.out"; then return 1; fi
}
run 8 "production build" build

echo
echo "self-check: $fails failing step(s)"
[ "$fails" -eq 0 ]
