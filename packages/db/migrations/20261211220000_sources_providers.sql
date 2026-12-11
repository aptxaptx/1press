-- Sources lane (CLAUDE.md section 45): provider policy + normalized provider items.
-- Galleries default disabled / metadata-only until a human reviews robots and terms.

create table if not exists public.providers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  url text not null,
  kind text not null check (kind in ('own', 'open', 'gallery')),
  access_method text not null check (access_method in ('api', 'feed', 'sitemap', 'partner', 'crawl', 'internal')),
  robots_status text not null default 'unknown' check (robots_status in ('allowed', 'disallowed', 'unknown', 'review')),
  terms_status text not null default 'unknown' check (terms_status in ('allowed', 'disallowed', 'unknown', 'review')),
  may_store text not null default 'metadata' check (may_store in ('full', 'thumbnail', 'metadata')),
  rate_limit_per_min int not null default 30 check (rate_limit_per_min > 0),
  last_reviewed_at timestamptz,
  last_synced_at timestamptz,
  contact text,
  trust_score real not null default 0.5 check (trust_score >= 0 and trust_score <= 1),
  enabled boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.provider_items (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers (id) on delete cascade,
  external_id text,
  title text not null,
  item_kind text not null default 'screen',
  platform text,
  screen_type text,
  ui_elements text[] not null default '{}',
  flow text,
  style text[] not null default '{}',
  colors text[] not null default '{}',
  source_url text not null,
  license text,
  thumbnail_key text,
  perceptual_hash text,
  quality_score real not null default 0 check (quality_score >= 0 and quality_score <= 1),
  open_license boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, source_url)
);

create index if not exists provider_items_provider_idx on public.provider_items (provider_id);
create index if not exists provider_items_phash_idx on public.provider_items (perceptual_hash) where perceptual_hash is not null;
create index if not exists provider_items_quality_idx on public.provider_items (quality_score desc);

alter table public.providers enable row level security;
alter table public.provider_items enable row level security;

-- Public read of enabled providers and their items; writes are service-role only.
drop policy if exists providers_public_read on public.providers;
create policy providers_public_read on public.providers
  for select using (enabled = true or auth.role() = 'service_role');

drop policy if exists provider_items_public_read on public.provider_items;
create policy provider_items_public_read on public.provider_items
  for select using (
    exists (
      select 1 from public.providers p
      where p.id = provider_id and (p.enabled = true or auth.role() = 'service_role')
    )
  );

drop policy if exists providers_service_write on public.providers;
create policy providers_service_write on public.providers
  for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

drop policy if exists provider_items_service_write on public.provider_items;
create policy provider_items_service_write on public.provider_items
  for all using (auth.role() = 'service_role') with check (auth.role() = 'service_role');

-- Seed: own + open sources enabled for metadata/full as appropriate; galleries disabled.
insert into public.providers (slug, name, url, kind, access_method, robots_status, terms_status, may_store, enabled, trust_score, notes)
values
  ('1press', '1press Explorer', 'https://1press.com', 'own', 'internal', 'allowed', 'allowed', 'full', true, 1.0, 'Our captures'),
  ('shadcn', 'shadcn/ui', 'https://ui.shadcn.com', 'open', 'api', 'allowed', 'allowed', 'metadata', true, 0.9, 'Public registry JSON'),
  ('radix', 'Radix Primitives', 'https://www.radix-ui.com', 'open', 'sitemap', 'unknown', 'allowed', 'metadata', true, 0.85, null),
  ('primer', 'Primer', 'https://primer.style', 'open', 'sitemap', 'unknown', 'allowed', 'metadata', true, 0.85, 'GitHub Primer'),
  ('carbon', 'Carbon', 'https://carbondesignsystem.com', 'open', 'sitemap', 'unknown', 'allowed', 'metadata', true, 0.85, null),
  ('govuk', 'GOV.UK Design System', 'https://design-system.service.gov.uk', 'open', 'sitemap', 'allowed', 'allowed', 'metadata', true, 0.9, null),
  ('material', 'Material Design', 'https://m3.material.io', 'open', 'sitemap', 'unknown', 'review', 'metadata', false, 0.7, null),
  ('fluent', 'Fluent UI', 'https://fluent2.microsoft.design', 'open', 'sitemap', 'unknown', 'review', 'metadata', false, 0.7, null),
  ('polaris', 'Shopify Polaris', 'https://polaris.shopify.com', 'open', 'sitemap', 'unknown', 'review', 'metadata', false, 0.7, null),
  ('atlassian', 'Atlassian Design', 'https://atlassian.design', 'open', 'sitemap', 'unknown', 'review', 'metadata', false, 0.7, null),
  ('ant', 'Ant Design', 'https://ant.design', 'open', 'sitemap', 'unknown', 'review', 'metadata', false, 0.7, null),
  ('chakra', 'Chakra UI', 'https://chakra-ui.com', 'open', 'sitemap', 'unknown', 'allowed', 'metadata', true, 0.8, null),
  ('mantine', 'Mantine', 'https://mantine.dev', 'open', 'sitemap', 'unknown', 'allowed', 'metadata', true, 0.8, null),
  ('heroui', 'HeroUI', 'https://www.heroui.com', 'open', 'sitemap', 'unknown', 'review', 'metadata', false, 0.7, null),
  ('21st', '21st.dev', 'https://21st.dev', 'open', 'api', 'unknown', 'review', 'metadata', false, 0.7, null),
  ('mobbin', 'Mobbin', 'https://mobbin.com', 'gallery', 'partner', 'review', 'review', 'metadata', false, 0.5, 'Deep-link only; never rehost'),
  ('refero', 'Refero', 'https://refero.design', 'gallery', 'partner', 'review', 'review', 'metadata', false, 0.5, 'Deep-link only'),
  ('dribbble', 'Dribbble', 'https://dribbble.com', 'gallery', 'partner', 'review', 'review', 'metadata', false, 0.4, 'Deep-link only'),
  ('behance', 'Behance', 'https://www.behance.net', 'gallery', 'partner', 'review', 'review', 'metadata', false, 0.4, 'Deep-link only'),
  ('godly', 'Godly', 'https://godly.website', 'gallery', 'sitemap', 'review', 'review', 'metadata', false, 0.5, 'Deep-link only'),
  ('landbook', 'Land-book', 'https://land-book.com', 'gallery', 'sitemap', 'review', 'review', 'metadata', false, 0.5, 'Deep-link only'),
  ('awwwards', 'Awwwards', 'https://www.awwwards.com', 'gallery', 'sitemap', 'review', 'review', 'metadata', false, 0.5, 'Deep-link only'),
  ('pageflows', 'Page Flows', 'https://pageflows.com', 'gallery', 'partner', 'review', 'review', 'metadata', false, 0.5, 'Deep-link only'),
  ('uisources', 'UI Sources', 'https://www.uisources.com', 'gallery', 'partner', 'review', 'review', 'metadata', false, 0.5, 'Deep-link only')
on conflict (slug) do nothing;
