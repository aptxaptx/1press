-- Community lane: creator studio (P6-04), studio review, notification emails (P6-09) and
-- lifecycle emails (P9-07). CLAUDE.md sections 15, 19, 24 and 29. New migration only; earlier
-- migrations are untouched.

-- Studio screens (P6-04) ------------------------------------------------------

-- Who uploaded a creator screen. Explorer and fixture screens leave it empty.
alter table public.screens add column if not exists created_by uuid references public.profiles (id) on delete set null;
create index if not exists screens_created_by_idx on public.screens (created_by) where created_by is not null;

-- Creators insert draft screens of their own, into an app they own (their studio app). Curators
-- publish them together with the pattern. Drafts stay private: only the uploader and curators read.
create policy screens_creator_insert on public.screens for insert
  with check (
    public.is_creator() and created_by = auth.uid() and source = 'creator' and status = 'draft'
    and exists (select 1 from public.apps a where a.id = app_id and a.claimed_by = auth.uid())
  );
create policy screens_creator_read on public.screens for select using (created_by = auth.uid());
create policy screens_creator_update on public.screens for update
  using (created_by = auth.uid() and source = 'creator' and status = 'draft')
  with check (created_by = auth.uid() and source = 'creator' and status = 'draft');

-- The signed-in creator's studio app ("by-<handle>"): the app row creator screens hang off.
-- It stays a draft until a curator publishes the first pattern; claimed_by credits the creator.
create or replace function public.studio_app() returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); p record; v_id uuid; v_slug text;
begin
  if me is null or not public.is_creator() then raise exception 'only creators use the studio'; end if;
  select id into v_id from apps where claimed_by = me and category = 'studio' order by created_at limit 1;
  if v_id is not null then return v_id; end if;
  select handle, coalesce(name, handle) as name into p from profiles where id = me;
  if p.handle is null then raise exception 'set a handle before publishing'; end if;
  v_slug := 'by-' || replace(p.handle, '_', '-');
  insert into apps (slug, name, url, description, category, credit_name, credit_url, claimed_by, status)
    values (v_slug, p.name, 'https://1press.com/@' || p.handle, 'Work published by @' || p.handle || ' on 1press.',
      'studio', p.name, 'https://1press.com/@' || p.handle, me, 'draft')
    on conflict (slug) do nothing
    returning id into v_id;
  if v_id is null then raise exception 'studio app slug % is taken', v_slug; end if;
  return v_id;
end $$;
revoke all on function public.studio_app() from public, anon;
grant execute on function public.studio_app() to authenticated;

-- Patterns: a curator's note when changes are requested or a pattern is rejected.
alter table public.patterns add column if not exists review_note text;

-- Creators may not feature their own work, rescore it or move credit: only curators change
-- featured_at, rubric, creator_id and review_note. The owner connection (no auth.uid()) is trusted.
create or replace function public.guard_pattern_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_curator() then return new; end if;
  if tg_op = 'INSERT' then
    if new.featured_at is not null or new.review_note is not null or new.rubric <> '{}'::jsonb
      or new.rubric_avg is not null then
      raise exception 'only curators set featuring, rubric or review notes';
    end if;
  elsif new.featured_at is distinct from old.featured_at or new.rubric is distinct from old.rubric
    or new.rubric_avg is distinct from old.rubric_avg or new.creator_id is distinct from old.creator_id
    or new.review_note is distinct from old.review_note then
    raise exception 'only curators change featuring, rubric, credit or review notes';
  end if;
  return new;
end $$;
revoke all on function public.guard_pattern_fields() from public, anon, authenticated;
create trigger patterns_guard_fields before insert or update on public.patterns
  for each row execute function public.guard_pattern_fields();

-- Curator review of a pattern in 'review': approve (publish pattern, its screen and studio app),
-- request changes, or reject. Approvals and rejections go to the public featuring log.
create or replace function public.review_pattern(p_id uuid, p_decision text, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare pt record; v_status text; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.is_curator() then raise exception 'only curators review patterns'; end if;
  if p_decision not in ('approve', 'changes', 'reject') then raise exception 'unknown decision %', p_decision; end if;
  select * into pt from patterns where id = p_id for update;
  if pt is null then raise exception 'pattern not found'; end if;
  if pt.status <> 'review' then raise exception 'pattern is not in review'; end if;
  if p_decision <> 'approve' and v_reason is null then raise exception 'a reason is required'; end if;
  v_status := case p_decision when 'approve' then 'published' when 'changes' then 'changes_requested' else 'rejected' end;
  update patterns set status = v_status, review_note = case when p_decision = 'approve' then null else v_reason end
    where id = p_id;
  if p_decision = 'approve' then
    update screens set status = 'published' where id = pt.screen_id and status = 'draft';
    update apps set status = 'published'
      where id = (select app_id from screens where id = pt.screen_id) and status = 'draft' and category = 'studio';
    insert into featuring_log (item_type, item_id, action, reason, curator_id)
      values ('pattern', p_id, 'approved', v_reason, auth.uid());
  elsif p_decision = 'reject' then
    insert into featuring_log (item_type, item_id, action, reason, curator_id)
      values ('pattern', p_id, 'rejected', v_reason, auth.uid());
  end if;
  if pt.creator_id is not null then
    perform public.notify(pt.creator_id,
      case p_decision when 'approve' then 'pattern_approved' when 'changes' then 'pattern_changes' else 'pattern_rejected' end,
      jsonb_build_object('itemType', 'pattern', 'itemId', p_id, 'title', pt.title, 'slug', pt.slug, 'reason', v_reason));
  end if;
  return v_status;
end $$;
revoke all on function public.review_pattern(uuid, text, text) from public, anon;
grant execute on function public.review_pattern(uuid, text, text) to authenticated;

-- Notification emails (P6-09) ------------------------------------------------

-- When the outbox job looked at a notification: emailed, or skipped (in-app only kind,
-- unsubscribed, no address). Null means not processed yet.
alter table public.notifications add column if not exists emailed_at timestamptz;
create index if not exists notifications_email_pending_idx on public.notifications (created_at) where emailed_at is null;

-- Outbox rows carry their List-Unsubscribe headers and the notification they came from.
alter table public.email_outbox add column if not exists headers jsonb not null default '{}';
alter table public.email_outbox add column if not exists notification_id uuid references public.notifications (id) on delete set null;

-- Lifecycle emails (P9-07) ---------------------------------------------------

-- One row per lifecycle email decision, so each fires once per person (and per ref: the month
-- for benchmark emails). outcome 'skipped' records an unsubscribed person so a later
-- resubscribe does not send a stale welcome.
create table public.lifecycle_emails (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('welcome', 'first_pull', 'benchmark')),
  ref text not null default '',
  outcome text not null check (outcome in ('queued', 'skipped')),
  outbox_id uuid references public.email_outbox (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);
create trigger lifecycle_emails_touch before update on public.lifecycle_emails
  for each row execute function public.touch_updated_at();
alter table public.lifecycle_emails enable row level security;
create policy lifecycle_emails_own_read on public.lifecycle_emails for select
  using (user_id = auth.uid() or public.is_admin());
grant select on public.lifecycle_emails to authenticated;
grant all on public.lifecycle_emails to service_role;
