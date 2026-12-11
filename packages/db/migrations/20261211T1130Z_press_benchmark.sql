-- Press lane (P3-01): benchmark runs metadata, immutable one-per-pair votes, monthly reports.

alter table public.benchmark_runs
  add column status text not null default 'done' check (status in ('queued', 'running', 'done', 'failed')),
  add column provider text not null default 'anthropic',
  add column input_tokens int not null default 0,
  add column output_tokens int not null default 0,
  add column duration_ms int,
  add column error text,
  add column context jsonb not null default '{}';
alter table public.benchmark_runs alter column image_url drop not null;

-- Raw run rows stay hidden while a month is open, so voters cannot map images to models.
drop policy if exists benchmark_runs_read on public.benchmark_runs;

create table public.benchmark_months (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'running' check (status in ('scheduled', 'running', 'voting', 'closed')),
  is_pilot boolean not null default true,
  title text,
  summary text,
  body text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.benchmark_months enable row level security;
create policy benchmark_months_read on public.benchmark_months for select using (true);
create policy benchmark_months_admin on public.benchmark_months for all using (public.is_admin()) with check (public.is_admin());
grant select on public.benchmark_months to anon, authenticated;
grant insert, update, delete on public.benchmark_months to authenticated;
grant all on public.benchmark_months to service_role;
create trigger benchmark_months_touch before update on public.benchmark_months for each row execute function public.touch_updated_at();

create policy benchmark_runs_read on public.benchmark_runs for select using (
  public.is_admin() or exists (select 1 from public.benchmark_months m where m.month = benchmark_runs.month and m.status = 'closed')
);

-- Votes: the choice is one of the pair, the pair is two different runs of the same brief and month,
-- one vote per voter per unordered pair, and votes can never be edited.
alter table public.benchmark_votes
  add column voter_key text generated always as (coalesce(voter_id::text, visitor_hash)) stored,
  add column ip_hash text,
  add constraint benchmark_votes_choice check (choice = run_a or choice = run_b),
  add constraint benchmark_votes_distinct check (run_a <> run_b),
  add constraint benchmark_votes_voter check (voter_id is not null or visitor_hash is not null);
create unique index benchmark_votes_one_per_pair on public.benchmark_votes (
  least(run_a, run_b), greatest(run_a, run_b), voter_key
);
create index on public.benchmark_votes (ip_hash, created_at);

create or replace function public.benchmark_vote_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare a record; b record;
begin
  if tg_op = 'UPDATE' then
    raise exception 'benchmark votes cannot be edited';
  end if;
  select month, brief_slug into a from public.benchmark_runs where id = new.run_a;
  select month, brief_slug into b from public.benchmark_runs where id = new.run_b;
  if a.month is null or b.month is null or a.month <> b.month or a.brief_slug <> b.brief_slug then
    raise exception 'a vote pair must be two runs of the same brief and month';
  end if;
  return new;
end $$;
create trigger benchmark_votes_guard before insert or update on public.benchmark_votes
  for each row execute function public.benchmark_vote_guard();
revoke update on public.benchmark_votes from anon, authenticated;
-- Hashed ids stay server-side.
revoke select on public.benchmark_votes from anon, authenticated;
grant select (id, voter_id, run_a, run_b, choice, is_pilot, created_at) on public.benchmark_votes to authenticated;
