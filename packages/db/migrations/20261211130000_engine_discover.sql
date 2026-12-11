-- Engine lane: Explorer discover candidates (P4-01). One row per candidate site, merged across sources.
create table if not exists public.explorer_candidates (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  name text not null,
  sources text[] not null default '{}',
  source_urls text[] not null default '{}',
  category text,
  platform text not null default 'web' check (platform in ('web', 'ios', 'android')),
  popularity real not null default 0,
  priority real not null default 0,
  status text not null default 'new' check (status in ('new', 'queued', 'captured', 'rejected')),
  reason text,
  app_id uuid references public.apps (id) on delete set null,
  meta jsonb not null default '{}',
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists explorer_candidates_rank_idx on public.explorer_candidates (status, priority desc);

create trigger explorer_candidates_touch before update on public.explorer_candidates
  for each row execute function public.touch_updated_at();

alter table public.explorer_candidates enable row level security;
create policy explorer_candidates_admin on public.explorer_candidates for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.explorer_candidates to authenticated;
