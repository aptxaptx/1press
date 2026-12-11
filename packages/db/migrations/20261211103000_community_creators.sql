-- Community lane, P6-01: creator schema (CLAUDE.md sections 8, 15, 29).
-- Profile fields and badges, applications with curator approval, invite codes that skip review,
-- founding numbers for the first 100 creators, and richer creator_stats.

alter table public.profiles
  add column if not exists location text,
  add column if not exists founding_number int unique check (founding_number between 1 and 100),
  add column if not exists creator_since timestamptz,
  add column if not exists email_unsubscribed text[] not null default '{}';

-- One open application per person.
create unique index if not exists creator_applications_one_pending
  on public.creator_applications (profile_id) where status = 'pending';
alter table public.creator_applications add column if not exists reason text;

-- Invite links. The code is shown once; only its SHA-256 is stored.
create table public.creator_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger creator_invites_touch before update on public.creator_invites
  for each row execute function public.touch_updated_at();
alter table public.creator_invites enable row level security;
create policy creator_invites_curate on public.creator_invites for all
  using (public.is_curator()) with check (public.is_curator());
grant select, insert, update, delete on public.creator_invites to authenticated;
grant all on public.creator_invites to service_role;

-- Promote a profile to creator. Security definer so the role guard sees the owner role;
-- callers must check permission first. Grants the founding badge to the first 100.
create or replace function public.grant_creator(p_profile uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('onepress_founding'));
  select founding_number into n from profiles where id = p_profile;
  if n is null then
    select coalesce(max(founding_number), 0) + 1 into n from profiles;
    if n > 100 then n := null; end if;
  end if;
  update profiles set
    role = case when role in ('curator', 'admin') then role else 'creator' end,
    founding_number = n,
    creator_since = coalesce(creator_since, now()),
    badges = case when n is not null and not ('founding' = any (badges)) then array_append(badges, 'founding') else badges end
  where id = p_profile;
  return n;
end $$;
revoke all on function public.grant_creator(uuid) from public, anon, authenticated;

-- Curators decide on applications.
create or replace function public.review_creator_application(p_id uuid, p_approve boolean, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if not public.is_curator() then raise exception 'only curators review applications'; end if;
  select * into a from creator_applications where id = p_id for update;
  if a is null then raise exception 'application not found'; end if;
  if a.status <> 'pending' then raise exception 'application already reviewed'; end if;
  update creator_applications
    set status = case when p_approve then 'approved' else 'rejected' end, reviewer_id = auth.uid(), reason = p_reason
    where id = p_id;
  if p_approve then perform public.grant_creator(a.profile_id); end if;
  return case when p_approve then 'approved' else 'rejected' end;
end $$;
revoke all on function public.review_creator_application(uuid, boolean, text) from public, anon;
grant execute on function public.review_creator_application(uuid, boolean, text) to authenticated;

-- Invited people skip review: redeem a code, become a creator.
create or replace function public.redeem_creator_invite(p_code text) returns int
language plpgsql security definer set search_path = public as $$
declare inv record; n int;
begin
  if auth.uid() is null then raise exception 'sign in to redeem an invite'; end if;
  select * into inv from creator_invites where code_hash = encode(digest(p_code, 'sha256'), 'hex') for update;
  if inv is null then raise exception 'invite not found'; end if;
  if inv.used_by is not null and inv.used_by <> auth.uid() then raise exception 'invite already used'; end if;
  if inv.expires_at < now() then raise exception 'invite expired'; end if;
  update creator_invites set used_by = auth.uid(), used_at = coalesce(used_at, now()) where id = inv.id;
  n := public.grant_creator(auth.uid());
  update creator_applications set status = 'approved', reason = 'invited' where profile_id = auth.uid() and status = 'pending';
  return n;
end $$;
revoke all on function public.redeem_creator_invite(text) from public, anon;
grant execute on function public.redeem_creator_invite(text) to authenticated;

-- Aggregates (owner rights, public): pulls, followers, saves of a creator's items.
create or replace view public.creator_stats as
  with p as (
    select creator_id, count(*) as pulls,
      count(*) filter (where created_at > now() - interval '7 days') as pulls_7d
    from public.pulls where creator_id is not null group by creator_id
  ), f as (
    select creator_id, count(*) as followers from public.follows group by creator_id
  ), s as (
    select pt.creator_id, count(*) as saves
    from public.saves sv join public.patterns pt on sv.item_type = 'pattern' and pt.id = sv.item_id
    where pt.creator_id is not null group by pt.creator_id
  )
  select coalesce(p.creator_id, f.creator_id, s.creator_id) as creator_id,
    coalesce(p.pulls, 0) as pulls,
    coalesce(p.pulls_7d, 0) as pulls_7d,
    coalesce(f.followers, 0) as followers,
    coalesce(s.saves, 0) as saves
  from p full join f on f.creator_id = p.creator_id
  full join s on s.creator_id = coalesce(p.creator_id, f.creator_id);
grant select on public.creator_stats to anon, authenticated;
