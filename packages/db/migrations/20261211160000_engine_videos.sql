-- Engine lane: interaction videos (P4-03). Short clips of menus, toggles, tabs, dialogs and
-- accordions recorded on a captured page, stored as MP4 and WebM with a poster frame.
create table if not exists public.screen_videos (
  id uuid primary key default gen_random_uuid(),
  screen_id uuid not null references public.screens (id) on delete cascade,
  kind text not null check (kind in ('toggle', 'menu', 'tabs', 'modal', 'accordion')),
  label text not null default '',
  mp4_url text not null,
  webm_url text not null,
  poster_url text not null,
  duration_ms integer not null check (duration_ms > 0 and duration_ms < 8000),
  bytes integer not null check (bytes > 0 and bytes <= 2097152),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists screen_videos_screen_idx on public.screen_videos (screen_id, position);

create trigger screen_videos_touch before update on public.screen_videos
  for each row execute function public.touch_updated_at();

alter table public.screen_videos enable row level security;
create policy screen_videos_read on public.screen_videos for select using (
  exists (select 1 from public.screens s where s.id = screen_id and s.status = 'published') or public.is_curator()
);
create policy screen_videos_curate on public.screen_videos for all using (public.is_curator()) with check (public.is_curator());
grant select on public.screen_videos to anon, authenticated;
grant insert, update, delete on public.screen_videos to authenticated;
