-- Main: submissions and the curator queue (P1-31, sections 18 and 19).
-- Every review action is a security definer function that checks is_curator() first, so a member
-- calling it directly gets an exception, and the existing RLS policies still stop direct writes.

-- Uploaded screenshots with their sizes (screens need width and height).
alter table public.submissions
  add column if not exists screenshot_meta jsonb not null default '[]';

create index if not exists submissions_status_idx on public.submissions (status, created_at);
create index if not exists screens_low_confidence_idx on public.screens (tag_confidence)
  where status = 'published' and tag_confidence < 0.6;

-- Hostname without www, lowercased; null for anything that is not http(s).
create or replace function public.url_host(p_url text) returns text
language sql immutable as $$
  select nullif(lower(regexp_replace(substring(p_url from '^https?://([^/:?#]+)'), '^www\.', '')), '')
$$;

-- Approve, request changes, or reject a pending submission.
-- Approve: find or create the app by host, publish uploaded screenshots as library screens
-- (source 'submission'), and put the site at the top of the Explorer's candidates so the rest
-- of it gets captured. Returns the app id on approve, else null.
create or replace function public.review_submission(
  p_id uuid,
  p_decision text,
  p_reason text default null,
  p_screen_type text default null,
  p_category text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  sub record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_host text;
  v_slug text;
  v_app uuid;
  v_shot jsonb;
begin
  if not public.is_curator() then raise exception 'only curators review submissions'; end if;
  if p_decision not in ('approve', 'changes', 'reject') then raise exception 'unknown decision %', p_decision; end if;
  select * into sub from submissions where id = p_id for update;
  if sub is null then raise exception 'submission not found'; end if;
  if sub.status not in ('pending', 'changes_requested') then raise exception 'submission already reviewed'; end if;
  if p_decision <> 'approve' and v_reason is null then raise exception 'a reason is required'; end if;

  if p_decision = 'approve' then
    v_host := public.url_host(sub.url);
    if v_host is null then raise exception 'submission url is not http(s)'; end if;
    select id into v_app from apps where public.url_host(url) = v_host order by created_at limit 1;
    if v_app is null then
      v_slug := trim(both '-' from regexp_replace(regexp_replace(v_host, '\.[a-z]+$', ''), '[^a-z0-9]+', '-', 'g'));
      if v_slug = '' then v_slug := 'app'; end if;
      if exists (select 1 from apps where slug = v_slug) then
        v_slug := v_slug || '-' || substr(md5(v_host), 1, 4);
      end if;
      insert into apps (slug, name, url, category, credit_name, credit_url, status)
        values (v_slug, initcap(split_part(v_host, '.', 1)), 'https://' || v_host,
                nullif(p_category, ''), initcap(split_part(v_host, '.', 1)), 'https://' || v_host, 'published')
        returning id into v_app;
    else
      update apps set status = 'published', updated_at = now() where id = v_app and status <> 'published';
    end if;

    for v_shot in select * from jsonb_array_elements(sub.screenshot_meta) loop
      insert into screens (app_id, platform, theme, screen_type, title, page_url, image_url,
                           width, height, alt_text, tag_confidence, source, status)
      values (v_app, 'web', 'light', nullif(p_screen_type, ''),
              coalesce(nullif(sub.note, ''), initcap(split_part(v_host, '.', 1)) || ' screen'),
              sub.url || '#submission-' || (v_shot ->> 'i'),
              v_shot ->> 'url', (v_shot ->> 'width')::int, (v_shot ->> 'height')::int,
              initcap(split_part(v_host, '.', 1)) || ' ' || coalesce(replace(nullif(p_screen_type, ''), '-', ' '), 'screen') || ' submitted by the community',
              case when nullif(p_screen_type, '') is null then 0.3 else 0.9 end,
              'submission', 'published');
    end loop;

    insert into explorer_candidates (url, name, sources, source_urls, category, platform, popularity, priority, app_id)
      values ('https://' || v_host, v_host, '{submission}', array['submission:' || p_id::text],
              nullif(p_category, ''), 'web', 0.8, 100, v_app)
      on conflict (url) do update set
        priority = greatest(explorer_candidates.priority, 100),
        app_id = coalesce(explorer_candidates.app_id, excluded.app_id),
        sources = (select array_agg(distinct s) from unnest(explorer_candidates.sources || excluded.sources) s),
        source_urls = (select array_agg(distinct s) from unnest(explorer_candidates.source_urls || excluded.source_urls) s),
        last_seen = now();
  end if;

  update submissions set
    status = case p_decision when 'approve' then 'approved' when 'changes' then 'changes_requested' else 'rejected' end,
    reviewer_id = auth.uid(), reason = v_reason, app_id = v_app, updated_at = now()
    where id = p_id;

  insert into featuring_log (item_type, item_id, action, reason, curator_id)
    select 'submission', p_id, case p_decision when 'approve' then 'approved' else 'rejected' end, v_reason, auth.uid()
    where p_decision <> 'changes';

  perform public.notify(sub.user_id, 'submission_reviewed', jsonb_build_object(
    'submissionId', p_id, 'decision', p_decision, 'url', sub.url, 'reason', v_reason,
    'appSlug', (select slug from apps where id = v_app)));
  return v_app;
end $$;
revoke all on function public.review_submission(uuid, text, text, text, text) from public, anon;
grant execute on function public.review_submission(uuid, text, text, text, text) to authenticated;

-- Fix a screen's tags; a curator's tags are trusted (confidence 1).
create or replace function public.curate_screen_tags(p_id uuid, p_screen_type text, p_ui_elements text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_curator() then raise exception 'only curators edit tags'; end if;
  if nullif(p_screen_type, '') is not null and not exists (
    select 1 from taxonomy where kind = 'screen_type' and slug = p_screen_type) then
    raise exception 'unknown screen type %', p_screen_type;
  end if;
  update screens set screen_type = nullif(p_screen_type, ''),
    ui_elements = coalesce((select array_agg(distinct e order by e) from unnest(p_ui_elements) e
                            where e in (select slug from taxonomy where kind = 'ui_element')), '{}'),
    tag_confidence = 1, updated_at = now()
    where id = p_id;
  if not found then raise exception 'screen not found'; end if;
end $$;
revoke all on function public.curate_screen_tags(uuid, text, text[]) from public, anon;
grant execute on function public.curate_screen_tags(uuid, text, text[]) to authenticated;

-- Publish or reject an Explorer draft screen.
create or replace function public.review_screen(p_id uuid, p_decision text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_curator() then raise exception 'only curators review screens'; end if;
  if p_decision not in ('publish', 'reject') then raise exception 'unknown decision %', p_decision; end if;
  update screens set status = case p_decision when 'publish' then 'published' else 'rejected' end,
    updated_at = now()
    where id = p_id and status = 'draft';
  if not found then raise exception 'screen is not a draft'; end if;
end $$;
revoke all on function public.review_screen(uuid, text) from public, anon;
grant execute on function public.review_screen(uuid, text) to authenticated;

-- Feature or unfeature a published pattern. Featured items need a rubric average of 4 or more
-- and 3 annotated callouts (section 5). The patterns_featuring_log trigger writes the log.
create or replace function public.feature_pattern(p_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not public.is_curator() then raise exception 'only curators feature patterns'; end if;
  select * into p from patterns where id = p_id for update;
  if p is null or p.status <> 'published' then raise exception 'pattern is not published'; end if;
  if p_on and (coalesce(p.rubric_avg, 0) < 4 or jsonb_array_length(p.callouts) < 3) then
    raise exception 'featured patterns need a rubric average of 4 and 3 callouts';
  end if;
  update patterns set featured_at = case when p_on then coalesce(featured_at, now()) else null end,
    updated_at = now() where id = p_id;
end $$;
revoke all on function public.feature_pattern(uuid, boolean) from public, anon;
grant execute on function public.feature_pattern(uuid, boolean) to authenticated;
