-- Row-level security (CLAUDE.md section 29): visitors read published items; members write
-- their own rows; only curators approve; only admins change roles.

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), case when auth.uid() is null then 'visitor' else 'member' end)
$$;
create or replace function public.is_curator() returns boolean language sql stable as $$
  select public.my_role() in ('curator', 'admin')
$$;
create or replace function public.is_admin() returns boolean language sql stable as $$
  select public.my_role() = 'admin'
$$;
create or replace function public.is_creator() returns boolean language sql stable as $$
  select public.my_role() in ('creator', 'curator', 'admin')
$$;

-- Enable RLS on every public table.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant insert on public.pulls, public.search_queries, public.takedown_requests, public.reports, public.benchmark_votes, public.presses, public.checks to anon;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- profiles: public read; own update (role changes guarded by trigger); admins all.
create policy profiles_read on public.profiles for select using (true);
create policy profiles_insert_own on public.profiles for insert with check (id = auth.uid() and role = 'member');
create policy profiles_update_own on public.profiles for update using (id = auth.uid() or public.is_admin());
create or replace function public.guard_role_change() returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'only admins change roles';
  end if;
  return new;
end $$;
create trigger profiles_guard_role before update on public.profiles for each row execute function public.guard_role_change();

create policy creator_applications_own on public.creator_applications for select using (profile_id = auth.uid() or public.is_curator());
create policy creator_applications_insert on public.creator_applications for insert with check (profile_id = auth.uid() and status = 'pending');
create policy creator_applications_review on public.creator_applications for update using (public.is_curator());

-- Library: published rows readable by all; curators manage; owners manage their own drafts.
create policy apps_read on public.apps for select using (status = 'published' or public.is_curator() or claimed_by = auth.uid());
create policy apps_curate on public.apps for all using (public.is_curator()) with check (public.is_curator());
create policy app_versions_read on public.app_versions for select using (true);
create policy app_versions_curate on public.app_versions for all using (public.is_curator()) with check (public.is_curator());
create policy screens_read on public.screens for select using (status = 'published' or public.is_curator());
create policy screens_curate on public.screens for all using (public.is_curator()) with check (public.is_curator());
create policy flows_read on public.flows for select using (status = 'published' or public.is_curator());
create policy flows_curate on public.flows for all using (public.is_curator()) with check (public.is_curator());
create policy element_crops_read on public.element_crops for select using (true);
create policy element_crops_curate on public.element_crops for all using (public.is_curator()) with check (public.is_curator());

create policy patterns_read on public.patterns for select using (status = 'published' or creator_id = auth.uid() or public.is_curator());
create policy patterns_creator_insert on public.patterns for insert with check (public.is_creator() and creator_id = auth.uid() and status in ('draft', 'review'));
create policy patterns_creator_update on public.patterns for update using (creator_id = auth.uid() and status <> 'published') with check (creator_id = auth.uid() and status in ('draft', 'review'));
create policy patterns_curate on public.patterns for all using (public.is_curator()) with check (public.is_curator());

create policy systems_read on public.systems for select using ((visibility in ('public', 'unlisted') and status = 'published') or owner_id = auth.uid() or public.is_curator());
create policy systems_owner_insert on public.systems for insert with check (owner_id = auth.uid() and (status in ('draft', 'review') or (visibility = 'private' and status = 'published')));
create policy systems_owner_update on public.systems for update using (owner_id = auth.uid()) with check (owner_id = auth.uid() and (status <> 'published' or visibility = 'private' or public.is_curator()));
create policy systems_owner_delete on public.systems for delete using (owner_id = auth.uid());
create policy systems_curate on public.systems for all using (public.is_curator()) with check (public.is_curator());
create policy system_versions_read on public.system_versions for select using (exists (select 1 from public.systems s where s.id = system_id));
create policy system_versions_owner on public.system_versions for insert with check (exists (select 1 from public.systems s where s.id = system_id and (s.owner_id = auth.uid() or public.is_curator())));

-- Pulls: anyone may log a pull for themselves; only admins read raw rows; creators read their own.
create policy pulls_insert on public.pulls for insert with check (user_id is null or user_id = auth.uid());
create policy pulls_read on public.pulls for select using (public.is_admin() or (creator_id is not null and creator_id = auth.uid()));

-- Member-owned rows.
create policy saves_own on public.saves for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy votes_read on public.votes for select using (true);
create policy votes_own on public.votes for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy votes_delete on public.votes for delete using (user_id = auth.uid());
create policy follows_read on public.follows for select using (true);
create policy follows_own on public.follows for insert with check (user_id = auth.uid());
create policy follows_delete on public.follows for delete using (user_id = auth.uid());
create policy collections_read on public.collections for select using (visibility = 'public' or owner_id = auth.uid());
create policy collections_own on public.collections for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy collection_items_read on public.collection_items for select using (exists (select 1 from public.collections c where c.id = collection_id));
create policy collection_items_own on public.collection_items for all
  using (exists (select 1 from public.collections c where c.id = collection_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.collections c where c.id = collection_id and c.owner_id = auth.uid()));

create policy comments_read on public.comments for select using (status = 'visible' or user_id = auth.uid() or public.is_curator());
create policy comments_insert on public.comments for insert with check (user_id = auth.uid() and status = 'visible');
create policy comments_update_own on public.comments for update using (user_id = auth.uid() or public.is_curator());
create policy comments_delete_own on public.comments for delete using (user_id = auth.uid() or public.is_curator());

create policy reports_insert on public.reports for insert with check (user_id is null or user_id = auth.uid());
create policy reports_read on public.reports for select using (public.is_curator());
create policy reports_update on public.reports for update using (public.is_curator());

create policy submissions_own_read on public.submissions for select using (user_id = auth.uid() or public.is_curator());
create policy submissions_insert on public.submissions for insert with check (user_id = auth.uid() and status = 'pending' and reviewer_id is null);
create policy submissions_review on public.submissions for update using (public.is_curator()) with check (public.is_curator());

create policy taxonomy_read on public.taxonomy for select using (true);
create policy taxonomy_curate on public.taxonomy for all using (public.is_curator()) with check (public.is_curator());
create policy lessons_read on public.lessons for select using (status = 'published' or public.is_curator());
create policy lessons_curate on public.lessons for all using (public.is_curator()) with check (public.is_curator());
create policy lesson_progress_own on public.lesson_progress for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy drills_read on public.drills for select using (true);
create policy drills_curate on public.drills for all using (public.is_curator()) with check (public.is_curator());
create policy drill_answers_own on public.drill_answers for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy presses_read on public.presses for select using (public or user_id = auth.uid() or public.is_admin());
create policy presses_insert on public.presses for insert with check (user_id is null or user_id = auth.uid());
create policy presses_update_own on public.presses for update using (user_id = auth.uid());
create policy checks_read on public.checks for select using (public or user_id = auth.uid());
create policy checks_insert on public.checks for insert with check (user_id is null or user_id = auth.uid());
create policy brands_own on public.brands for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy weekly_read on public.weekly_issues for select using (published_at is not null and published_at <= now() or public.is_curator());
create policy weekly_curate on public.weekly_issues for all using (public.is_curator()) with check (public.is_curator());
create policy benchmark_runs_read on public.benchmark_runs for select using (true);
create policy benchmark_runs_admin on public.benchmark_runs for all using (public.is_admin()) with check (public.is_admin());
create policy benchmark_votes_insert on public.benchmark_votes for insert with check ((voter_id is null or voter_id = auth.uid()) and is_pilot = false or public.is_curator());
create policy benchmark_votes_read on public.benchmark_votes for select using (public.is_admin() or voter_id = auth.uid());

create policy explorer_jobs_admin on public.explorer_jobs for all using (public.is_admin()) with check (public.is_admin());
create policy search_queries_insert on public.search_queries for insert with check (true);
create policy search_queries_admin on public.search_queries for select using (public.is_admin());
create policy api_keys_own on public.api_keys for select using (user_id = auth.uid());
create policy api_keys_insert on public.api_keys for insert with check (user_id = auth.uid());
create policy api_keys_update on public.api_keys for update using (user_id = auth.uid());
create policy oauth_clients_admin on public.oauth_clients for all using (public.is_admin()) with check (public.is_admin());
create policy oauth_tokens_own on public.oauth_tokens for select using (user_id = auth.uid());
create policy oauth_tokens_revoke on public.oauth_tokens for delete using (user_id = auth.uid());
create policy notifications_own on public.notifications for select using (user_id = auth.uid());
create policy notifications_mark on public.notifications for update using (user_id = auth.uid());
create policy tool_saves_own on public.tool_saves for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy workspaces_own on public.workspaces for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy takedown_insert on public.takedown_requests for insert with check (status = 'open');
create policy takedown_admin on public.takedown_requests for select using (public.is_admin());
create policy takedown_update on public.takedown_requests for update using (public.is_admin());
create policy ai_usage_admin on public.ai_usage for select using (public.is_admin());
create policy rate_limits_none on public.rate_limits for select using (public.is_admin());

grant select on public.item_stats, public.creator_stats to anon, authenticated;

-- New auth user -> profile row.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  insert into public.workspaces (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
