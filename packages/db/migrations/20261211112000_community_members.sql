-- Community lane: comments and reports guards (P9-03), collections ordering (P9-05),
-- weekly issue sends (P9-06), public featuring log (P9-08), GDPR export and delete (P9-09).

-- Comments ---------------------------------------------------------------

-- Replies stay on the same item; at most 10 comments per member per hour (DECISIONS D-19);
-- members edit their body or remove their own comment, only curators hide or restore.
-- Runs with the caller's rights so current_user tells end users (anon, authenticated) from servers.
create or replace function public.guard_comment() returns trigger
language plpgsql set search_path = public as $$
declare recent int; parent record; end_user boolean := current_user in ('anon', 'authenticated');
begin
  if tg_op = 'INSERT' then
    if new.parent_id is not null then
      select item_type, item_id into parent from comments where id = new.parent_id;
      if parent is null or parent.item_type <> new.item_type or parent.item_id <> new.item_id then
        raise exception 'reply must be on the same item';
      end if;
    end if;
    if end_user and not public.is_curator() then
      select count(*) into recent from comments where user_id = new.user_id and created_at > now() - interval '1 hour';
      if recent >= 10 then raise exception 'rate limited: try again later'; end if;
    end if;
  elsif tg_op = 'UPDATE' then
    if end_user and new.status is distinct from old.status and not public.is_curator()
      and not (new.status = 'removed' and old.user_id = auth.uid()) then
      raise exception 'only curators moderate comments';
    end if;
    if end_user and new.body is distinct from old.body and old.user_id is distinct from auth.uid() then
      raise exception 'only the author edits a comment';
    end if;
  end if;
  return new;
end $$;
create trigger comments_guard before insert or update on public.comments
  for each row execute function public.guard_comment();

-- Reports: reason required, 10 per hour per member, curators record the outcome.
alter table public.reports
  add column if not exists reviewer_id uuid references public.profiles (id) on delete set null,
  add column if not exists resolution text;
alter table public.reports add constraint reports_reason_len check (char_length(reason) between 3 and 1000);
create or replace function public.guard_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare recent int;
begin
  if new.user_id is not null and not public.is_curator() then
    select count(*) into recent from reports where user_id = new.user_id and created_at > now() - interval '1 hour';
    if recent >= 10 then raise exception 'rate limited: try again later'; end if;
  end if;
  return new;
end $$;
create trigger reports_guard before insert on public.reports
  for each row execute function public.guard_report();

-- Collections ------------------------------------------------------------

create index if not exists collection_items_order on public.collection_items (collection_id, position);

-- Move one item to a new 0-based position and renumber the rest densely. Runs with the caller's
-- rights, so RLS limits it to the collection owner.
create or replace function public.move_collection_item(p_collection uuid, p_item_type text, p_item_id uuid, p_position int)
returns void language plpgsql as $$
declare ids record; i int := 0; target int;
begin
  if not exists (select 1 from collection_items where collection_id = p_collection and item_type = p_item_type and item_id = p_item_id) then
    raise exception 'item not in collection';
  end if;
  select greatest(0, least(p_position, count(*)::int - 1)) into target from collection_items where collection_id = p_collection;
  for ids in
    select item_type, item_id from collection_items
    where collection_id = p_collection and not (item_type = p_item_type and item_id = p_item_id)
    order by position, created_at
  loop
    if i = target then i := i + 1; end if;
    update collection_items set position = i where collection_id = p_collection and item_type = ids.item_type and item_id = ids.item_id;
    i := i + 1;
  end loop;
  update collection_items set position = target where collection_id = p_collection and item_type = p_item_type and item_id = p_item_id;
end $$;
revoke all on function public.move_collection_item(uuid, text, uuid, int) from public, anon;
grant execute on function public.move_collection_item(uuid, text, uuid, int) to authenticated;

-- Weekly breakdowns ------------------------------------------------------

alter table public.weekly_issues
  add column if not exists summary text,
  add column if not exists hero_image_url text,
  add column if not exists sent_at timestamptz,
  add column if not exists recipients int;

-- Featuring log (section 18: a public log of featuring decisions) ---------

create table public.featuring_log (
  id bigint generated always as identity primary key,
  item_type text not null,
  item_id uuid not null,
  action text not null check (action in ('featured', 'unfeatured', 'approved', 'rejected')),
  reason text,
  curator_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.featuring_log (created_at desc);
alter table public.featuring_log enable row level security;
create policy featuring_log_read on public.featuring_log for select using (true);
create policy featuring_log_curate on public.featuring_log for insert with check (public.is_curator());
grant select on public.featuring_log to anon, authenticated;
grant insert on public.featuring_log to authenticated;
grant all on public.featuring_log to service_role;

create or replace function public.log_pattern_featuring() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.featured_at is not null and old.featured_at is null then
    insert into featuring_log (item_type, item_id, action, curator_id) values ('pattern', new.id, 'featured', auth.uid());
  elsif new.featured_at is null and old.featured_at is not null then
    insert into featuring_log (item_type, item_id, action, curator_id) values ('pattern', new.id, 'unfeatured', auth.uid());
  end if;
  return new;
end $$;
create trigger patterns_featuring_log after update of featured_at on public.patterns
  for each row execute function public.log_pattern_featuring();

-- GDPR -------------------------------------------------------------------

-- Everything stored about the caller, as one JSON document.
create or replace function public.export_my_data() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); out jsonb;
begin
  if me is null then raise exception 'sign in to export your data'; end if;
  select jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from profiles p where p.id = me),
    'email', (select email from auth.users where id = me),
    'workspace', (select to_jsonb(w) from workspaces w where w.user_id = me),
    'saves', coalesce((select jsonb_agg(to_jsonb(x)) from saves x where x.user_id = me), '[]'),
    'votes', coalesce((select jsonb_agg(to_jsonb(x)) from votes x where x.user_id = me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(x)) from follows x where x.user_id = me), '[]'),
    'collections', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('items',
      coalesce((select jsonb_agg(to_jsonb(i) order by i.position) from collection_items i where i.collection_id = c.id), '[]')))
      from collections c where c.owner_id = me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(x)) from comments x where x.user_id = me), '[]'),
    'reports', coalesce((select jsonb_agg(to_jsonb(x)) from reports x where x.user_id = me), '[]'),
    'submissions', coalesce((select jsonb_agg(to_jsonb(x)) from submissions x where x.user_id = me), '[]'),
    'creator_applications', coalesce((select jsonb_agg(to_jsonb(x)) from creator_applications x where x.profile_id = me), '[]'),
    'patterns', coalesce((select jsonb_agg(to_jsonb(x) - 'search') from patterns x where x.creator_id = me), '[]'),
    'systems', coalesce((select jsonb_agg(to_jsonb(x)) from systems x where x.owner_id = me), '[]'),
    'brands', coalesce((select jsonb_agg(to_jsonb(x)) from brands x where x.owner_id = me), '[]'),
    'presses', coalesce((select jsonb_agg(to_jsonb(x)) from presses x where x.user_id = me), '[]'),
    'checks', coalesce((select jsonb_agg(to_jsonb(x)) from checks x where x.user_id = me), '[]'),
    'pulls', coalesce((select jsonb_agg(jsonb_build_object('item_type', x.item_type, 'item_id', x.item_id, 'source', x.source, 'client', x.client, 'created_at', x.created_at)) from pulls x where x.user_id = me), '[]'),
    'lesson_progress', coalesce((select jsonb_agg(to_jsonb(x)) from lesson_progress x where x.user_id = me), '[]'),
    'drill_answers', coalesce((select jsonb_agg(to_jsonb(x)) from drill_answers x where x.user_id = me), '[]'),
    'tool_saves', coalesce((select jsonb_agg(to_jsonb(x)) from tool_saves x where x.user_id = me), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(x)) from notifications x where x.user_id = me), '[]'),
    'api_keys', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'prefix', x.prefix, 'created_at', x.created_at)) from api_keys x where x.user_id = me), '[]')
  ) into out;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- Delete the caller's account. Owned content cascades; pulls and published credits keep
-- counting but lose the link to the person (on delete set null).
create or replace function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h text;
begin
  if me is null then raise exception 'sign in to delete your account'; end if;
  select handle into h from profiles where id = me;
  if p_confirm is distinct from coalesce(h, 'delete') then raise exception 'confirmation does not match'; end if;
  delete from auth.users where id = me;
  delete from profiles where id = me;
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
