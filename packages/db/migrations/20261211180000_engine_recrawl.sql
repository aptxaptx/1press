-- Engine lane: recrawl and Redesign watch (P4-07).
-- Recrawls update an app's current screens in place. When a redesign is detected, the previous
-- screens are kept as history rows marked superseded (library and search show only current rows;
-- /a/[slug]/history shows superseded rows by version), and a Redesign watch draft goes to curators.
alter table public.screens add column if not exists superseded_at timestamptz;
create index if not exists screens_current_idx on public.screens (app_id, page_url, viewport, theme)
  where superseded_at is null;

create table if not exists public.redesign_posts (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps (id) on delete cascade,
  from_version_id uuid references public.app_versions (id) on delete set null,
  to_version_id uuid references public.app_versions (id) on delete set null,
  title text not null,
  body text not null,
  before_url text,
  after_url text,
  visual_change real not null,
  system_diff jsonb not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'published', 'dismissed')),
  reviewer_id uuid references public.profiles (id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists redesign_posts_status_idx on public.redesign_posts (status, created_at desc);

create trigger redesign_posts_touch before update on public.redesign_posts
  for each row execute function public.touch_updated_at();

alter table public.redesign_posts enable row level security;
create policy redesign_posts_read on public.redesign_posts for select using (status = 'published' or public.is_curator());
create policy redesign_posts_curate on public.redesign_posts for all using (public.is_curator()) with check (public.is_curator());
grant select on public.redesign_posts to anon, authenticated;
grant insert, update, delete on public.redesign_posts to authenticated;
