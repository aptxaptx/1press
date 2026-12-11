#!/usr/bin/env bash
# P1-36 deploy. Reads keys from .env.
#   bash scripts/deploy.sh            deploy web (Vercel), MCP service and workers (Fly) when tokens exist;
#                                     otherwise build and serve production locally on :3100.
#   ONEPRESS_TUNNEL=1 bash scripts/deploy.sh
#                                     also expose the local build through a Cloudflare quick tunnel.
#                                     Opt-in only: it publishes this machine's server to the internet,
#                                     so run it on a build VM, never on a personal computer (section 37).
# Writes the URL to docs/LIVE.md and the top of docs/PROGRESS.md, then curl-checks / and /mcp.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
record() {
  printf '# Live preview\n\n%s\n\nUpdated %s by scripts/deploy.sh (%s).\n' "$1" "$(now)" "$2" > docs/LIVE.md
  sed -i.bak -E "s|^Live preview: .*|Live preview: $1 (updated $(now))|" docs/PROGRESS.md && rm -f docs/PROGRESS.md.bak
}
check() {
  local url="$1"
  curl -fsS -o /dev/null --max-time 20 "$url/" && echo "ok  $url/"
  if [ -n "${2:-}" ]; then curl -fsS -o /dev/null --max-time 20 "$2/health" && echo "ok  $2/health"; fi
}

if [ -n "${VERCEL_TOKEN:-}" ] && [ -n "${FLY_API_TOKEN:-}" ]; then
  npx -y vercel@latest deploy --prod --yes --token "$VERCEL_TOKEN" --cwd apps/web > .cache/vercel-url.txt
  WEB_URL="$(tail -n1 .cache/vercel-url.txt)"
  flyctl deploy --config services/mcp/fly.toml services/mcp --access-token "$FLY_API_TOKEN"
  flyctl deploy --config apps/workers/fly.toml --dockerfile apps/workers/Dockerfile . --access-token "$FLY_API_TOKEN"
  MCP_URL="https://onepress-mcp.fly.dev"
  record "$WEB_URL (MCP: $MCP_URL/mcp)" "Vercel + Fly.io"
  check "$WEB_URL" "$MCP_URL"
  exit 0
fi

echo "No VERCEL_TOKEN and FLY_API_TOKEN: building production locally."
(cd apps/web && NEXT_DIST_DIR=.next-build npx next build)
cargo build --release --manifest-path services/mcp/Cargo.toml
pkill -f "next start -p 3100" 2>/dev/null || true
pkill -f "onepress-mcp" 2>/dev/null || true
mkdir -p logs
(cd apps/web && NEXT_DIST_DIR=.next-build nohup npx next start -p 3100 > ../../logs/web-prod.log 2>&1 &)
(PORT=8787 SITE_URL="${SITE_URL:-http://127.0.0.1:3100}" PUBLIC_URL="${PUBLIC_URL:-http://127.0.0.1:8787}" INTERNAL_API_URL="${INTERNAL_API_URL:-http://127.0.0.1:3100}" nohup services/mcp/target/release/onepress-mcp > logs/mcp-prod.log 2>&1 &)
sleep 5
check "http://localhost:3100" "http://localhost:8787"

if [ "${ONEPRESS_TUNNEL:-}" = "1" ]; then
  command -v cloudflared > /dev/null || brew install cloudflared
  nohup cloudflared tunnel --url http://localhost:3100 > logs/tunnel.log 2>&1 &
  for _ in $(seq 1 30); do
    URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' logs/tunnel.log | head -n1 || true)"
    [ -n "$URL" ] && break; sleep 1
  done
  [ -n "${URL:-}" ] || { echo "tunnel did not start; see logs/tunnel.log"; exit 1; }
  record "$URL" "local production build + Cloudflare quick tunnel"
  check "$URL"
else
  record "http://localhost:3100 (local production build; not public)" "local production build"
fi
