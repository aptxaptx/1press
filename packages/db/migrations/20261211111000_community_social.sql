-- Community lane: creator analytics (P6-08), notifications and email outbox (P6-09),
-- claiming (P6-10) and trending (P9-02). CLAUDE.md sections 15, 18, 24, 27 and 29.

-- Analytics (P6-08) --------------------------------------------------------

-- The signed-in creator's pulls over the last p_days UTC days (today included), in the same shape
-- as creatorAnalytics() in packages/community/src/analytics.ts. Reads the pulls table directly,
-- so every number matches it.
create or replace function public.creator_analytics(p_days int default 30, p_top int default 10)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  n_days int := greatest(1, least(coalesce(p_days, 30), 366));
  v_today date := (now() at time zone 'utc')::date;
  v_start date := v_today - (n_days - 1);
  v_out jsonb;
begin
  if me is null then raise exception 'sign in to see analytics'; end if;
  with w as (
    select (created_at at time zone 'utc')::date as day, source, coalesce(nullif(client, ''), 'unknown') as client,
      item_type, item_id
    from pulls
    where creator_id = me and created_at >= (v_start::timestamp at time zone 'utc')
      and created_at < ((v_today + 1)::timestamp at time zone 'utc')
  ), per_day as (
    select g::date as day,
      count(w.day) filter (where w.source = 'copy') as copy,
      count(w.day) filter (where w.source = 'mcp') as mcp,
      count(w.day) filter (where w.source = 'api') as api,
      count(w.day) filter (where w.source = 'export') as export,
      count(w.day) filter (where w.source = 'ai_app') as ai_app,
      count(w.day) as total
    from generate_series(v_start, v_today, interval '1 day') g
    left join w on w.day = g::date
    group by g
  ), series as (
    select jsonb_agg(jsonb_build_object('date', to_char(day, 'YYYY-MM-DD'), 'copy', copy, 'mcp', mcp,
      'api', api, 'export', export, 'ai_app', ai_app, 'total', total) order by day) as v
    from per_day
  ), tops as (
    select coalesce(jsonb_agg(jsonb_build_object('itemType', item_type, 'itemId', item_id, 'pulls', n)
      order by n desc, item_type, item_id), '[]') as v
    from (
      select item_type, item_id::text as item_id, count(*) as n from w where item_id is not null
      group by item_type, item_id order by n desc, item_type, item_id::text limit greatest(coalesce(p_top, 10), 0)
    ) t
  ), by_client as (
    select coalesce(jsonb_agg(jsonb_build_object('client', client, 'pulls', n) order by n desc, client), '[]') as v
    from (select client, count(*) as n from w group by client) c
  )
  select jsonb_build_object(
    'days', n_days,
    'from', to_char(v_start, 'YYYY-MM-DD'),
    'to', to_char(v_today, 'YYYY-MM-DD'),
    'series', (select v from series),
    'totals', (select jsonb_build_object(
      'all', count(*),
      'copy', count(*) filter (where source = 'copy'),
      'mcp', count(*) filter (where source = 'mcp'),
      'api', count(*) filter (where source = 'api'),
      'export', count(*) filter (where source = 'export'),
      'ai_app', count(*) filter (where source = 'ai_app')) from w),
    'topItems', (select v from tops),
    'clients', (select v from by_client),
    'allTime', (select count(*) from pulls where creator_id = me),
    'followers', (select count(*) from follows where creator_id = me),
    'saves', (select count(*) from saves sv join patterns pt on sv.item_type = 'pattern' and pt.id = sv.item_id
              where pt.creator_id = me)
  ) into v_out;
  return v_out;
end $$;
revoke all on function public.creator_analytics(int, int) from public, anon;
grant execute on function public.creator_analytics(int, int) to authenticated, service_role;

-- Notifications (P6-09) ----------------------------------------------------

create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
-- A milestone is announced once per creator, even if two pull batches race.
create unique index if not exists notifications_milestone_once
  on public.notifications (user_id, ((payload ->> 'milestone')))
  where kind = 'pull_milestone';

-- Internal: insert one in-app notification. Not callable by clients.
create or replace function public.notify(p_user uuid, p_kind text, p_payload jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into notifications (user_id, kind, payload) values (p_user, p_kind, coalesce(p_payload, '{}'));
end $$;
revoke all on function public.notify(uuid, text, jsonb) from public, anon, authenticated;

-- New follower -> the creator.
create or replace function public.notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(new.creator_id, 'new_follower', jsonb_build_object(
    'followerId', new.user_id,
    'handle', (select handle from profiles where id = new.user_id),
    'name', (select name from profiles where id = new.user_id)));
  return null;
end $$;
revoke all on function public.notify_follow() from public, anon, authenticated;
create trigger follows_notify after insert on public.follows
  for each row execute function public.notify_follow();

-- Comment on a pattern or system -> its creator (or owner), unless they wrote it.
create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; title text; slug text;
begin
  if new.item_type = 'pattern' then
    select p.creator_id, p.title, p.slug into owner, title, slug from patterns p where p.id = new.item_id;
  elsif new.item_type = 'system' then
    select coalesce(s.creator_id, s.owner_id), s.name, s.slug into owner, title, slug from systems s where s.id = new.item_id;
  else
    return null;
  end if;
  if owner is null or owner = new.user_id then return null; end if;
  perform public.notify(owner, 'comment', jsonb_build_object(
    'commentId', new.id, 'itemType', new.item_type, 'itemId', new.item_id, 'title', title, 'slug', slug,
    'authorId', new.user_id, 'handle', (select handle from profiles where id = new.user_id)));
  return null;
end $$;
revoke all on function public.notify_comment() from public, anon, authenticated;
create trigger comments_notify after insert on public.comments
  for each row execute function public.notify_comment();

-- Creator application approved -> the applicant.
create or replace function public.notify_application() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform public.notify(new.profile_id, 'creator_approved', jsonb_build_object('applicationId', new.id));
  end if;
  return null;
end $$;
revoke all on function public.notify_application() from public, anon, authenticated;
create trigger creator_applications_notify after update of status on public.creator_applications
  for each row execute function public.notify_application();

-- Pattern featured -> its creator.
create or replace function public.notify_featured() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.featured_at is not null and old.featured_at is null and new.creator_id is not null then
    perform public.notify(new.creator_id, 'featured', jsonb_build_object(
      'itemType', 'pattern', 'itemId', new.id, 'title', new.title, 'slug', new.slug));
  end if;
  return null;
end $$;
revoke all on function public.notify_featured() from public, anon, authenticated;
create trigger patterns_notify_featured after update of featured_at on public.patterns
  for each row execute function public.notify_featured();

-- Pull milestones (100, 1,000, 10,000 total pulls). Statement-level with a transition table,
-- because the Rust service batch-inserts pulls. A per-creator advisory lock makes the
-- before/after count exact across concurrent batches; the unique index makes it once-only.
create or replace function public.notify_pull_milestones() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; total bigint; m int;
begin
  for r in select creator_id, count(*) as n from new_pulls where creator_id is not null group by creator_id loop
    perform pg_advisory_xact_lock(hashtext('onepress_pull_milestone'), hashtext(r.creator_id::text));
    select count(*) into total from pulls where creator_id = r.creator_id;
    foreach m in array array[100, 1000, 10000] loop
      if total - r.n < m and total >= m then
        insert into notifications (user_id, kind, payload)
          values (r.creator_id, 'pull_milestone', jsonb_build_object('milestone', m, 'total', total))
          on conflict do nothing;
        update profiles set badges = array_append(badges, 'pulled_' || m)
          where id = r.creator_id and not (('pulled_' || m) = any (badges));
      end if;
    end loop;
  end loop;
  return null;
end $$;
revoke all on function public.notify_pull_milestones() from public, anon, authenticated;
create trigger pulls_milestones after insert on public.pulls
  referencing new table as new_pulls
  for each statement execute function public.notify_pull_milestones();

-- Email outbox: rendered emails waiting for Resend (or a local sender). Written and read by the
-- server with the service role; admins can read it; users have no direct access.
create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  to_email text not null,
  kind text not null,
  subject text not null,
  html text not null,
  text text not null,
  unsubscribe_token text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  provider_id text,
  error text,
  attempts int not null default 0,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index email_outbox_queued_idx on public.email_outbox (status, created_at) where status = 'queued';
create trigger email_outbox_touch before update on public.email_outbox
  for each row execute function public.touch_updated_at();
alter table public.email_outbox enable row level security;
create policy email_outbox_admin_read on public.email_outbox for select using (public.is_admin());
grant select on public.email_outbox to authenticated;
grant all on public.email_outbox to service_role;

-- Claiming (P6-10) ----------------------------------------------------------

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_type text not null check (item_type in ('app', 'pattern')),
  item_id uuid not null,
  domain text not null check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  method text not null check (method in ('dns', 'email')),
  token text not null default encode(gen_random_bytes(16), 'hex'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'approved', 'rejected')),
  reviewer_id uuid references public.profiles (id) on delete set null,
  reason text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index claims_one_open on public.claims (user_id, item_type, item_id)
  where status in ('pending', 'verified');
create index claims_status_idx on public.claims (status, created_at);
create trigger claims_touch before update on public.claims
  for each row execute function public.touch_updated_at();
alter table public.claims enable row level security;
create policy claims_read on public.claims for select using (user_id = auth.uid() or public.is_curator());
create policy claims_insert on public.claims for insert
  with check (user_id = auth.uid() and status = 'pending' and reviewer_id is null and verified_at is null);
create policy claims_curate on public.claims for update using (public.is_curator()) with check (public.is_curator());
grant select, insert, update on public.claims to authenticated;
grant all on public.claims to service_role;

-- Who a pull of this item credits: the pattern or system creator, else whoever claimed the app.
create or replace function public.creator_for_item(p_item_type text, p_item_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case p_item_type
    when 'pattern' then (
      select coalesce(p.creator_id, a.claimed_by) from patterns p
      join screens s on s.id = p.screen_id join apps a on a.id = s.app_id where p.id = p_item_id)
    when 'screen' then (
      select a.claimed_by from screens s join apps a on a.id = s.app_id where s.id = p_item_id)
    when 'flow' then (
      select a.claimed_by from flows f join apps a on a.id = f.app_id where f.id = p_item_id)
    when 'system' then (
      select coalesce(sy.creator_id, a.claimed_by) from systems sy
      left join apps a on a.id = sy.app_id where sy.id = p_item_id)
    else null
  end
$$;
revoke all on function public.creator_for_item(text, uuid) from public;
grant execute on function public.creator_for_item(text, uuid) to anon, authenticated, service_role;

-- Pull writers may leave creator_id empty; fill it so credit always follows the current owner.
create or replace function public.fill_pull_creator() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.creator_id is null and new.item_id is not null then
    new.creator_id := public.creator_for_item(new.item_type, new.item_id);
  end if;
  return new;
end $$;
revoke all on function public.fill_pull_creator() from public, anon, authenticated;
create trigger pulls_fill_creator before insert on public.pulls
  for each row execute function public.fill_pull_creator();

-- Curators approve a verified claim; credit moves to the claimant.
create or replace function public.approve_claim(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c record; current_creator uuid;
begin
  if not public.is_curator() then raise exception 'only curators review claims'; end if;
  select * into c from claims where id = p_id for update;
  if c is null then raise exception 'claim not found'; end if;
  if c.status <> 'verified' then raise exception 'claim is not verified'; end if;
  if c.item_type = 'app' then
    update apps set claimed_by = c.user_id where id = c.item_id;
    if not found then raise exception 'app not found'; end if;
    update patterns set creator_id = c.user_id
      where creator_id is null and screen_id in (select id from screens where app_id = c.item_id);
    update systems set creator_id = c.user_id where creator_id is null and app_id = c.item_id;
  else
    select creator_id into current_creator from patterns where id = c.item_id for update;
    if not found then raise exception 'pattern not found'; end if;
    if current_creator is not null and current_creator <> c.user_id then
      raise exception 'pattern already credited to another creator';
    end if;
    update patterns set creator_id = c.user_id where id = c.item_id;
  end if;
  update claims set status = 'approved', reviewer_id = auth.uid() where id = p_id;
  update claims set status = 'rejected', reviewer_id = auth.uid(), reason = 'another claim was approved'
    where item_type = c.item_type and item_id = c.item_id and id <> p_id and status in ('pending', 'verified');
  perform public.notify(c.user_id, 'claim_approved', jsonb_build_object(
    'claimId', c.id, 'itemType', c.item_type, 'itemId', c.item_id, 'domain', c.domain));
end $$;
revoke all on function public.approve_claim(uuid) from public, anon;
grant execute on function public.approve_claim(uuid) to authenticated;

create or replace function public.reject_claim(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_curator() then raise exception 'only curators review claims'; end if;
  update claims set status = 'rejected', reviewer_id = auth.uid(), reason = p_reason
    where id = p_id and status in ('pending', 'verified');
  if not found then raise exception 'claim not found or already reviewed'; end if;
end $$;
revoke all on function public.reject_claim(uuid, text) from public, anon;
grant execute on function public.reject_claim(uuid, text) to authenticated;

-- Trending (P9-02) -----------------------------------------------------------

-- Events from the last 7 days, each weighted and decayed with a 48-hour half-life:
-- pull 1, save 2, vote 1.5 x value (a downvote subtracts). Mirrors trending.ts.
create or replace view public.trending_items as
  with ev as (
    select item_type, item_id, created_at, 1.0::float8 as w, 'pull'::text as kind
      from public.pulls where item_id is not null and created_at > now() - interval '7 days'
    union all
    select item_type, item_id, created_at, 2.0::float8, 'save'
      from public.saves where created_at > now() - interval '7 days'
    union all
    select item_type, item_id, created_at, (1.5 * value)::float8, 'vote'
      from public.votes where created_at > now() - interval '7 days'
  )
  select item_type, item_id,
    sum(w * power(0.5::float8, greatest(extract(epoch from (now() - created_at))::float8 / 3600.0, 0) / 48.0))
      as score,
    count(*) filter (where kind = 'pull') as pulls_7d,
    count(*) filter (where kind = 'save') as saves_7d,
    count(*) filter (where kind = 'vote') as votes_7d
  from ev group by item_type, item_id;
grant select on public.trending_items to anon, authenticated, service_role;
