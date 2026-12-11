-- Community lane: engagement UI support (P9-03 comments and reports, P9-04 feed, P9-09 delete my account).
-- New migration only; earlier migrations stay untouched.

-- Delete my account (P9-09): a creator, curator or claimant could not delete their account because
-- these references had no delete rule. Published work stays and keeps its pulls; it loses the
-- link to the person, as delete_my_account() promises.
alter table public.patterns drop constraint patterns_creator_id_fkey,
  add constraint patterns_creator_id_fkey foreign key (creator_id) references public.profiles (id) on delete set null;
alter table public.systems drop constraint systems_creator_id_fkey,
  add constraint systems_creator_id_fkey foreign key (creator_id) references public.profiles (id) on delete set null;
alter table public.apps drop constraint apps_claimed_by_fkey,
  add constraint apps_claimed_by_fkey foreign key (claimed_by) references public.profiles (id) on delete set null;
alter table public.weekly_issues drop constraint weekly_issues_author_id_fkey,
  add constraint weekly_issues_author_id_fkey foreign key (author_id) references public.profiles (id) on delete set null;
alter table public.submissions drop constraint submissions_reviewer_id_fkey,
  add constraint submissions_reviewer_id_fkey foreign key (reviewer_id) references public.profiles (id) on delete set null;
alter table public.creator_applications drop constraint creator_applications_reviewer_id_fkey,
  add constraint creator_applications_reviewer_id_fkey foreign key (reviewer_id) references public.profiles (id) on delete set null;
alter table public.taxonomy drop constraint taxonomy_intro_author_id_fkey,
  add constraint taxonomy_intro_author_id_fkey foreign key (intro_author_id) references public.profiles (id) on delete set null;

-- Comments: the rate-limit check and "my comments" read by author and time; moderation reads by status.
create index if not exists comments_user_recent on public.comments (user_id, created_at desc);
create index if not exists comments_status_recent on public.comments (status, created_at desc) where status <> 'visible';
create index if not exists reports_open on public.reports (status, created_at desc);

-- Feed (P9-04): newest published work of followed creators, keyset-paginated on (created_at, id).
create index if not exists patterns_creator_feed on public.patterns (creator_id, created_at desc, id)
  where status = 'published';
create index if not exists systems_creator_feed on public.systems (creator_id, created_at desc, id)
  where status = 'published' and visibility = 'public';

-- Public comment counts per item (comments_read hides non-visible rows per reader; counts should not).
create or replace view public.item_comment_counts as
  select item_type, item_id, count(*)::int as comments
  from public.comments where status = 'visible' group by item_type, item_id;
grant select on public.item_comment_counts to anon, authenticated, service_role;

-- delete_my_account(): the credit guards (guard_pattern_fields, guard_system_credit) stop members
-- from moving credit, which also blocked the "on delete set null" above when a creator deleted
-- their own account. After the confirmation check, finish as the server: clear the request claims
-- for the rest of this transaction, so the guards trust the cascade. Same checks as before.
create or replace function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h text;
begin
  if me is null then raise exception 'sign in to delete your account'; end if;
  select handle into h from profiles where id = me;
  if p_confirm is distinct from coalesce(h, 'delete') then raise exception 'confirmation does not match'; end if;
  perform set_config('request.jwt.claims', '{}', true);
  delete from auth.users where id = me;
  delete from profiles where id = me;
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
