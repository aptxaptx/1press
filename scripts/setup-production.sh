#!/usr/bin/env bash
# Generate app secrets and (when tokens exist) create Fly MCP.
# Never prints secret values after writing them. Fill the Cursor Apps secure form
# from .cache/app-secrets.env (gitignored) — do not paste secrets into chat.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .cache

rand() { openssl rand -hex 32; }

SECRETS_FILE=".cache/app-secrets.env"
if [ ! -f "$SECRETS_FILE" ]; then
  cat > "$SECRETS_FILE" <<EOF
# Generated $(date -u +%Y-%m-%dT%H:%M:%SZ). Gitignored. Copy into
# https://cursor.com/dashboard/apps/security/secrets — never into chat.
API_KEY_PEPPER=$(rand)
INTERNAL_API_TOKEN=$(rand)
REVALIDATE_SECRET=$(rand)
PRESS_HASH_SECRET=$(rand)
OAUTH_SHARED_SECRET=$(rand)
# Fill after creating the Supabase project (Settings > API):
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
# Fill after Fly MCP is live (https://<app>.fly.dev — no trailing slash):
SEARCH_API_URL=
EOF
  chmod 600 "$SECRETS_FILE"
  echo "Wrote $SECRETS_FILE (self-chosen secrets generated)."
else
  echo "Keeping existing $SECRETS_FILE"
fi

echo
echo "=== 1) Supabase Auth (no LLM) ==="
echo "Create a project at https://supabase.com/dashboard → New project."
echo "Authentication → URL configuration: add your app origin + /auth/callback and /auth/confirm**."
echo "Enable Email (magic link), Google, and GitHub providers as needed."
echo "Copy Project URL → SUPABASE_URL, anon public → SUPABASE_ANON_KEY, service_role → SUPABASE_SERVICE_ROLE_KEY."
echo "Paste those three into $SECRETS_FILE, then into Apps > App Secrets."
echo
echo "=== 2) Fly MCP (search API) ==="
if [ -z "${FLY_API_TOKEN:-}" ]; then
  echo "FLY_API_TOKEN is not set in this shell."
  echo "Create a token at https://fly.io/user/personal_access_tokens and export FLY_API_TOKEN,"
  echo "then re-run: bash scripts/setup-production.sh"
  echo "Or deploy from your machine: fly auth login && fly deploy -c services/mcp/fly.toml services/mcp"
else
  export PATH="${HOME}/.fly/bin:${PATH}"
  command -v flyctl >/dev/null || curl -L https://fly.io/install.sh | sh
  if ! flyctl apps list --json 2>/dev/null | grep -q '"Name":"onepress-mcp"'; then
    flyctl apps create onepress-mcp --org personal 2>/dev/null || flyctl apps create onepress-mcp || true
  fi
  # Secrets for MCP (same pepper/token as the web app)
  # shellcheck disable=SC1090
  set -a; . "$SECRETS_FILE"; set +a
  flyctl secrets set -a onepress-mcp \
    API_KEY_PEPPER="${API_KEY_PEPPER}" \
    INTERNAL_API_TOKEN="${INTERNAL_API_TOKEN}" \
    OAUTH_SHARED_SECRET="${OAUTH_SHARED_SECRET}" \
    SITE_URL="${SITE_URL:-https://onepress.apps.grok.bot}" \
    PUBLIC_URL="${PUBLIC_URL:-https://onepress-mcp.fly.dev}" \
    --stage 2>/dev/null || true
  flyctl deploy --config services/mcp/fly.toml services/mcp --access-token "$FLY_API_TOKEN"
  MCP_URL="https://onepress-mcp.fly.dev"
  if grep -q '^SEARCH_API_URL=$' "$SECRETS_FILE" || grep -q '^SEARCH_API_URL=$' "$SECRETS_FILE"; then
    sed -i.bak "s|^SEARCH_API_URL=.*|SEARCH_API_URL=${MCP_URL}|" "$SECRETS_FILE" && rm -f "$SECRETS_FILE.bak"
  fi
  echo "MCP health: $(curl -fsS --max-time 15 "${MCP_URL}/health" || echo failed)"
fi

echo
echo "=== 3) Cursor Apps secrets ==="
echo "Open https://cursor.com/dashboard/apps/security/secrets"
echo "Set every non-empty key from $SECRETS_FILE."
echo "Confirm removal of ANTHROPIC_API_KEY — this product uses heuristic tagging and template Press only."
echo "Postgres for the web app is provided by cursor-app.json (DATABASE_URL); you do not set it."
echo
echo "Done. After secrets are saved, republish the app from Grok Build."
