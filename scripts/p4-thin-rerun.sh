#!/usr/bin/env bash
# Re-run thin apps after P4-12 queue drains (pages 14).
set -euo pipefail
cd "$(dirname "$0")/.."
export DATABASE_URL="${DATABASE_URL:-postgres://postgres@127.0.0.1:54322/onepress_engine}"
THIN=$(psql -At "$DATABASE_URL" -c "
select string_agg(slug, ',' order by screens, slug)
from (
  select a.slug, count(s.id)::int as screens
  from apps a left join screens s on s.app_id=a.id
  where a.slug not in ('instagram','threads','community-fixtures')
  group by a.slug
  having count(s.id) <= 6
) t;")
NAMED="anthropic,allbirds,calm,medium,mastodon,bluesky,runway,airbnb,webflow"
APPS=$(printf '%s,%s' "$THIN" "$NAMED" | tr ',' '\n' | sed '/^$/d' | sort -u | paste -sd, -)
echo "thin re-run: $APPS"
pnpm --filter @1press/workers exec tsx src/scale/run.ts --apps "$APPS" --pages 14 --concurrency 5
pnpm --filter @1press/workers flows:redetect
pnpm --filter @1press/workers explorer:report
