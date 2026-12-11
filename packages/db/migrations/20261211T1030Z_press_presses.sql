-- Press lane (P2-01, P2-09): press pipeline columns, Taste DNA cache, daily AI budget alerts,
-- and tighter anonymous access to presses.

alter table public.presses
  add column ip_hash text,
  add column input_kind text not null default 'url' check (input_kind in ('url', 'upload')),
  add column mode text not null default 'rules' check (mode in ('ai', 'rules', 'cache')),
  add column cached_from uuid references public.presses (id) on delete set null,
  add column outline jsonb,
  add column before_mobile_url text,
  add column cards jsonb not null default '{}',
  add column progress jsonb not null default '[]',
  add column attempts int not null default 0,
  add column started_at timestamptz,
  add column finished_at timestamptz;
create index on public.presses (ip_hash, created_at);
create index presses_queue_idx on public.presses (created_at) where status = 'queued';

-- Visitors may only queue a press; scores, images and costs are written by the server.
drop policy if exists presses_insert on public.presses;
create policy presses_insert on public.presses for insert with check (
  (user_id is null or user_id = auth.uid())
  and status = 'queued' and score is null and after_url is null and before_url is null
  and cost_cents = 0 and cached_from is null
);
-- Owners may only toggle visibility.
revoke update on public.presses from authenticated;
grant update (public) on public.presses to authenticated;
-- Hashed visitor ids stay server-side.
revoke select on public.presses from anon, authenticated;
grant select (id, user_id, input_url, upload_url, input_kind, taste_id, status, error, score, marks, tokens,
  before_url, before_mobile_url, after_url, after_html, prompt, public, mode, cards, progress, duration_ms,
  created_at, updated_at) on public.presses to anon, authenticated;

-- Taste DNA cards (section 16, /dna/[domain]), one row per domain, refreshed when stale.
create table public.taste_dna (
  domain text primary key check (domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  status text not null default 'queued' check (status in ('queued', 'capturing', 'done', 'failed')),
  error text,
  palette jsonb not null default '[]',
  type jsonb not null default '{}',
  rhythm jsonb not null default '{}',
  summary text not null default '',
  score int,
  taste_id text,
  image_url text,
  attempts int not null default 0,
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index taste_dna_queue_idx on public.taste_dna (created_at) where status = 'queued';
alter table public.taste_dna enable row level security;
create policy taste_dna_read on public.taste_dna for select using (status = 'done' or public.is_admin());
create policy taste_dna_admin on public.taste_dna for all using (public.is_admin()) with check (public.is_admin());
grant select on public.taste_dna to anon, authenticated;
grant insert, update, delete on public.taste_dna to authenticated;
grant all on public.taste_dna to service_role;
create trigger taste_dna_touch before update on public.taste_dna for each row execute function public.touch_updated_at();

-- One budget alert per feature per UTC day (section 33: alert at 80%).
create table public.budget_alerts (
  day date not null,
  feature text not null,
  spent_cents numeric(10, 4) not null,
  budget_cents int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (day, feature)
);
alter table public.budget_alerts enable row level security;
create policy budget_alerts_admin on public.budget_alerts for select using (public.is_admin());
grant select on public.budget_alerts to authenticated;
grant all on public.budget_alerts to service_role;
create trigger budget_alerts_touch before update on public.budget_alerts for each row execute function public.touch_updated_at();
