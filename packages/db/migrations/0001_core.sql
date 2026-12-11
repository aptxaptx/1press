-- 1press core schema (CLAUDE.md section 29). Runs unchanged on Supabase.
create extension if not exists vector;
create extension if not exists pg_trgm;
create extension if not exists pgcrypto;

create or replace function public.arr_text(text[]) returns text
language sql immutable parallel safe as $$ select coalesce(array_to_string($1, ' '), '') $$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- People -----------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{2,30}$'),
  name text,
  avatar_url text,
  bio text,
  links jsonb not null default '[]',
  role text not null default 'member' check (role in ('member', 'creator', 'curator', 'admin')),
  specialties text[] not null default '{}',
  badges text[] not null default '{}',
  email_opt_in boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.creator_applications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  portfolio_url text not null,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewer_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Library ----------------------------------------------------------------

create table public.apps (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  url text not null,
  description text,
  category text,
  platforms text[] not null default '{web}',
  logo_url text,
  credit_name text not null,
  credit_url text not null,
  claimed_by uuid references public.profiles (id),
  status text not null default 'published' check (status in ('draft', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.app_versions (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps (id) on delete cascade,
  captured_at timestamptz not null default now(),
  design_system jsonb not null default '{}',
  diff_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.app_versions (app_id, captured_at desc);

create table public.screens (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps (id) on delete cascade,
  app_version_id uuid references public.app_versions (id) on delete set null,
  platform text not null default 'web' check (platform in ('web', 'ios', 'android')),
  viewport int,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  screen_type text,
  title text,
  page_url text,
  image_url text not null,
  thumb_url text,
  blur_data_url text,
  width int not null,
  height int not null,
  ocr_text text not null default '',
  ui_elements text[] not null default '{}',
  colors text[] not null default '{}',
  styles text[] not null default '{}',
  alt_text text,
  summary text,
  tag_confidence real not null default 1,
  image_embedding vector(512),
  text_embedding vector(384),
  taste_score int check (taste_score between 0 and 100),
  source text not null default 'explorer' check (source in ('explorer', 'submission', 'creator', 'fixture')),
  status text not null default 'published' check (status in ('draft', 'published', 'rejected', 'hidden')),
  captured_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '') || ' ' || coalesce(screen_type, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '') || ' ' || coalesce(alt_text, '')), 'B') ||
    setweight(to_tsvector('english', public.arr_text(ui_elements) || ' ' || public.arr_text(styles)), 'B') ||
    setweight(to_tsvector('english', left(ocr_text, 20000)), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index screens_search_idx on public.screens using gin (search);
create index screens_type_idx on public.screens (screen_type);
create index screens_app_idx on public.screens (app_id);
create index screens_elements_idx on public.screens using gin (ui_elements);
create index screens_status_idx on public.screens (status, captured_at desc);
create index screens_text_emb_idx on public.screens using hnsw (text_embedding vector_cosine_ops);
create index screens_image_emb_idx on public.screens using hnsw (image_embedding vector_cosine_ops);
create index screens_title_trgm_idx on public.screens using gin ((coalesce(title, '') || ' ' || coalesce(summary, '')) gin_trgm_ops);

create table public.flows (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  app_id uuid not null references public.apps (id) on delete cascade,
  name text not null,
  flow_type text not null,
  screen_ids uuid[] not null default '{}',
  step_notes text[] not null default '{}',
  status text not null default 'published' check (status in ('draft', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.flows (app_id);
create index on public.flows (flow_type);

create table public.element_crops (
  id uuid primary key default gen_random_uuid(),
  screen_id uuid not null references public.screens (id) on delete cascade,
  element_type text not null,
  bbox jsonb not null,
  image_url text not null,
  embedding vector(512),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.element_crops (element_type);

create table public.patterns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  screen_id uuid not null references public.screens (id) on delete cascade,
  creator_id uuid references public.profiles (id),
  title text not null,
  summary text,
  tokens jsonb not null default '{}',
  prompt text not null,
  prompt_variants jsonb not null default '{}',
  why jsonb not null default '[]',
  callouts jsonb not null default '[]',
  rubric jsonb not null default '{}',
  rubric_avg real,
  status text not null default 'draft' check (status in ('draft', 'review', 'changes_requested', 'published', 'rejected')),
  featured_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('english', title), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(why::text, '')), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.patterns using gin (search);
create index on public.patterns (status, featured_at desc);

create table public.systems (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  owner_id uuid references public.profiles (id) on delete cascade,
  creator_id uuid references public.profiles (id),
  app_id uuid references public.apps (id) on delete set null,
  source text not null default 'explorer' check (source in ('explorer', 'creator', 'brand', 'fork', 'tool')),
  visibility text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'rejected')),
  forked_from uuid references public.systems (id) on delete set null,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.system_versions (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems (id) on delete cascade,
  version int not null,
  tokens jsonb not null default '{}',
  components jsonb not null default '[]',
  rules jsonb not null default '[]',
  prompt text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (system_id, version)
);
alter table public.systems add constraint systems_current_version_fk
  foreign key (current_version_id) references public.system_versions (id) on delete set null;

-- Pulls and social -------------------------------------------------------

create table public.pulls (
  id bigint generated always as identity primary key,
  item_type text not null check (item_type in ('screen', 'pattern', 'system', 'flow', 'press', 'principle')),
  item_id uuid,
  version_id uuid,
  creator_id uuid references public.profiles (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  visitor_hash text,
  source text not null check (source in ('copy', 'mcp', 'api', 'export', 'ai_app')),
  client text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.pulls (item_type, item_id);
create index on public.pulls (creator_id, created_at);
create index on public.pulls (created_at);

create table public.saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_type text not null,
  item_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);
create table public.votes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_type text not null,
  item_id uuid not null,
  value smallint not null default 1 check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);
create table public.follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  creator_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, creator_id),
  check (user_id <> creator_id)
);

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text,
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.collection_items (
  collection_id uuid not null references public.collections (id) on delete cascade,
  item_type text not null,
  item_id uuid not null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection_id, item_type, item_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_type text not null,
  item_id uuid not null,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  status text not null default 'visible' check (status in ('visible', 'hidden', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.comments (item_type, item_id, created_at);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  item_type text not null,
  item_id uuid not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  url text not null,
  screenshots text[] not null default '{}',
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'changes_requested')),
  reviewer_id uuid references public.profiles (id),
  reason text,
  app_id uuid references public.apps (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Taxonomy and learning --------------------------------------------------

create table public.taxonomy (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('screen_type', 'ui_element', 'flow_type', 'style', 'category')),
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  parent_id uuid references public.taxonomy (id),
  intro text,
  intro_author_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, slug)
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  track text not null,
  slug text not null,
  title text not null,
  summary text not null,
  body text not null,
  quiz jsonb not null default '[]',
  pattern_ids uuid[] not null default '{}',
  position int not null default 0,
  status text not null default 'published' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (track, slug)
);
create table public.lesson_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  completed_at timestamptz,
  quiz_score int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create table public.drills (
  id uuid primary key default gen_random_uuid(),
  better_screen_id uuid references public.screens (id) on delete cascade,
  worse_image_url text not null,
  better_image_url text not null,
  principle_slug text,
  explanation text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.drill_answers (
  user_id uuid not null references public.profiles (id) on delete cascade,
  drill_id uuid not null references public.drills (id) on delete cascade,
  correct boolean not null,
  answered_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, drill_id)
);

-- Press, checks, brands --------------------------------------------------

create table public.presses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  visitor_hash text,
  input_url text,
  upload_url text,
  input_hash text not null,
  taste_id text not null,
  status text not null default 'queued' check (status in ('queued', 'capturing', 'scoring', 'reprinting', 'done', 'failed')),
  error text,
  score int,
  marks jsonb not null default '[]',
  tokens jsonb not null default '{}',
  before_url text,
  after_url text,
  after_html text,
  prompt text,
  public boolean not null default true,
  cost_cents int not null default 0,
  duration_ms int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.presses (input_hash, taste_id, created_at desc);
create index on public.presses (visitor_hash, created_at);

create table public.checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  input_hash text not null,
  score int not null,
  marks jsonb not null default '[]',
  roast text,
  public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  brief jsonb not null default '{}',
  taste_pick_ids uuid[] not null default '{}',
  palette jsonb not null default '{}',
  type jsonb not null default '{}',
  logo_svgs text[] not null default '{}',
  voice jsonb not null default '{}',
  sliders jsonb not null default '{}',
  system_id uuid references public.systems (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Community content ------------------------------------------------------

create table public.weekly_issues (
  id uuid primary key default gen_random_uuid(),
  number int not null unique,
  slug text not null unique,
  title text not null,
  app_id uuid references public.apps (id),
  author_id uuid references public.profiles (id),
  body text not null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.benchmark_runs (
  id uuid primary key default gen_random_uuid(),
  month text not null,
  model text not null,
  brief_slug text not null,
  with_1press boolean not null,
  image_url text not null,
  html text,
  cost_cents int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (month, model, brief_slug, with_1press)
);
create table public.benchmark_votes (
  id uuid primary key default gen_random_uuid(),
  voter_id uuid references public.profiles (id) on delete set null,
  visitor_hash text,
  run_a uuid not null references public.benchmark_runs (id) on delete cascade,
  run_b uuid not null references public.benchmark_runs (id) on delete cascade,
  choice uuid not null,
  is_pilot boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Engine -----------------------------------------------------------------

create table public.explorer_jobs (
  id uuid primary key default gen_random_uuid(),
  app_id uuid references public.apps (id) on delete cascade,
  kind text not null,
  stage text not null,
  payload jsonb not null default '{}',
  idempotency_key text unique,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'dead')),
  attempts int not null default 0,
  max_attempts int not null default 3,
  run_after timestamptz not null default now(),
  cost_cents int not null default 0,
  error text,
  timings jsonb not null default '{}',
  result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index explorer_jobs_ready_idx on public.explorer_jobs (status, run_after) where status = 'queued';

create table public.search_queries (
  id bigint generated always as identity primary key,
  query text not null,
  filters jsonb not null default '{}',
  result_count int not null,
  clicked_id uuid,
  source text not null default 'web',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.search_queries (result_count, created_at) where result_count = 0;

create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  prefix text not null unique,
  secret_hash text not null,
  scopes text[] not null default '{read}',
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.oauth_clients (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  client_secret_hash text,
  name text not null,
  redirect_uris text[] not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references public.oauth_clients (client_id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('code', 'access', 'refresh')),
  token_hash text not null unique,
  code_challenge text,
  redirect_uri text,
  scopes text[] not null default '{read}',
  expires_at timestamptz not null,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.tool_saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  tool text not null,
  name text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.workspaces (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  active_system_id uuid references public.systems (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.takedown_requests (
  id uuid primary key default gen_random_uuid(),
  contact text not null,
  url text not null,
  item_id uuid,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'rejected')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  feature text not null,
  model text not null,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_cents numeric(10, 4) not null default 0,
  ref_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ai_usage (created_at);

create table public.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (bucket, window_start)
);

-- updated_at triggers on every table that has the column.
do $$
declare t record;
begin
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_name = c.table_name and tb.table_schema = c.table_schema
    where c.table_schema = 'public' and c.column_name = 'updated_at' and tb.table_type = 'BASE TABLE'
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()',
      t.table_name || '_touch', t.table_name);
  end loop;
end $$;

-- Views ------------------------------------------------------------------

-- Aggregates are public; raw pulls stay private (views run with owner rights).
create view public.item_stats as
  select item_type, item_id,
    count(*) as pulls,
    count(*) filter (where created_at > now() - interval '7 days') as pulls_7d
  from public.pulls group by item_type, item_id;

create view public.creator_stats as
  select creator_id,
    count(*) as pulls,
    count(*) filter (where created_at > now() - interval '7 days') as pulls_7d
  from public.pulls where creator_id is not null group by creator_id;
