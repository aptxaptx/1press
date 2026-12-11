#!/usr/bin/env bash
# preflight.sh: check the machine is ready before bash run.sh.
# Prints PASS / WARN / FAIL per item. Exit code 1 if any FAIL.
set -u
cd "$(dirname "$0")"
fail=0
pass() { printf '  \033[32mPASS\033[0m %s\n' "$1"; }
warn() { printf '  \033[33mWARN\033[0m %s\n' "$1"; }
bad()  { printf '  \033[31mFAIL\033[0m %s\n' "$1"; fail=1; }
has()  { command -v "$1" > /dev/null 2>&1; }
# timeout is missing on stock macOS; fall back to gtimeout, else run without a limit
if ! has timeout; then
  if has gtimeout; then timeout() { gtimeout "$@"; }; else timeout() { shift; "$@"; }; fi
fi

echo "Files"
for f in CLAUDE.md MASTER_PROMPT.md run.sh; do [ -s "$f" ] && pass "$f" || bad "$f missing"; done
grep -q '^## 40\. Live preview' CLAUDE.md 2>/dev/null && pass "CLAUDE.md is the new version (has section 40)" || bad "CLAUDE.md is the old version (no section 40)"
grep -q 'docs/LIVE_URL' MASTER_PROMPT.md 2>/dev/null && pass "MASTER_PROMPT.md is the new version" || bad "MASTER_PROMPT.md is the old version"
[ -f docs/REPORT.md ] && bad "docs/REPORT.md already exists; run.sh would stop at once" || pass "no leftover docs/REPORT.md"

echo "Keys in .env"
if [ -f .env ]; then
  set -a; . ./.env; set +a
  for k in ANTHROPIC_API_KEY NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY DATABASE_URL \
           FLY_API_TOKEN UPSTASH_REDIS_REST_URL UPSTASH_REDIS_REST_TOKEN R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET \
           GITHUB_TOKEN VERCEL_TOKEN; do
    [ -n "${!k:-}" ] && pass "$k" || warn "$k empty (that part will be mocked)"
  done
  for k in RESEND_API_KEY NEXT_PUBLIC_POSTHOG_KEY SENTRY_DSN; do
    [ -n "${!k:-}" ] && pass "$k" || warn "$k empty (optional)"
  done
else
  bad ".env missing (cp .env.example .env and fill it in)"
fi

echo "Claude Code"
if has claude; then
  pass "claude $(claude --version 2>/dev/null | head -n1)"
  if out="$(timeout 90 claude -p 'Reply with the single word: ready' 2>&1)" && echo "$out" | grep -qi ready; then
    pass "claude -p works (logged in or key exported)"
  else
    bad "claude -p failed: run 'claude login' or export ANTHROPIC_API_KEY in this shell. Output: $(echo "$out" | head -n2)"
  fi
else
  bad "claude not installed (npm i -g @anthropic-ai/claude-code)"
fi

echo "Tools"
for t in node npx git; do has "$t" && pass "$t" || bad "$t missing"; done
has pnpm && pass "pnpm" || warn "pnpm missing (agent can run: npm i -g pnpm)"
has cargo && pass "cargo (Rust)" || warn "cargo missing (agent needs Rust for services/mcp; install rustup)"
has md5sum && pass "md5sum" || bad "md5sum missing; run.sh would delete every frame"
has ffmpeg && pass "ffmpeg" || warn "ffmpeg missing (no time-lapse; agent may install it)"
has cloudflared && pass "cloudflared" || warn "cloudflared missing (agent may install it)"
if has docker && docker info > /dev/null 2>&1; then pass "docker running (local Supabase)"; else bad "docker not running; self-check step 3 (local Supabase) will fail"; fi
has supabase && pass "supabase CLI" || warn "supabase CLI missing (agent can use npx supabase)"
has flyctl && pass "flyctl" || warn "flyctl missing"

echo "Node version"
if has node; then
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [ "$major" -ge 20 ] && pass "node $major" || bad "node $major; Next.js needs 20+"
fi

echo "Git"
if git rev-parse --is-inside-work-tree > /dev/null 2>&1; then
  pass "git repo"
  if url="$(git remote get-url origin 2>/dev/null)"; then
    pass "origin = $url"
    timeout 20 git ls-remote origin > /dev/null 2>&1 && pass "can reach origin" || bad "cannot reach origin (auth?)"
  else
    bad "no origin remote (git remote add origin <empty repo url>)"
  fi
  git config user.email > /dev/null && pass "git user.email set" || bad "git user.email not set"
else
  bad "not a git repo (git init, then add origin)"
fi

echo "Playwright"
if [ "$(uname)" = "Linux" ]; then
  sudo -n true 2> /dev/null && pass "passwordless sudo (for --with-deps)" || bad "no passwordless sudo; playwright --with-deps will fail and no frames get captured"
else
  pass "not Linux; --with-deps needs no sudo"
fi

echo "Machine"
[ -f /.dockerenv ] || [ -n "${container:-}" ] || [ "$(uname)" = "Linux" ] && pass "looks like a VM or container" \
  || warn "this looks like a personal machine; the spec says run only in a fresh VM or container"
free_gb="$(df -Pk . | awk 'NR==2 {print int($4/1048576)}')"
[ "$free_gb" -ge 20 ] && pass "${free_gb} GB free disk" || warn "only ${free_gb} GB free; frames, node_modules and Rust builds need 20+"
if ss -ltn 2> /dev/null | grep -q ':3000 ' || lsof -i :3000 > /dev/null 2>&1; then warn "port 3000 already in use"; else pass "port 3000 free"; fi

echo
echo "Not checkable from here, confirm by hand:"
echo "  - monthly spend limits set on Anthropic and every cloud account"
echo "  - Vercel project linked to the GitHub repo"
echo "  - keys in .env were made only for 1press"
echo
[ "$fail" -eq 0 ] && echo "Ready: bash run.sh" || echo "Fix the FAIL lines, then run this again."
exit "$fail"
