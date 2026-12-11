-- Community lane: claim guard (P6-10). CLAUDE.md sections 15 and 32. New migration only.
--
-- A claim must name the domain the claimed work lives on: the app's host or a parent domain of it
-- (claiming linear.app covers app.linear.app). Without this a member could prove ownership of a
-- domain they control and attach it to someone else's app. Studio apps and work that already has a
-- creator or claimant cannot be claimed here; those go through the credit dispute process.

-- Lowercase host of a URL without "www." and port; null when there is none.
create or replace function public.url_host(p_url text) returns text
language sql immutable as $$
  select nullif(regexp_replace(
    lower(split_part(split_part(split_part(regexp_replace(coalesce(p_url, ''), '^[a-zA-Z][a-zA-Z0-9+.-]*://', ''), '/', 1), '?', 1), ':', 1)),
    '^www\.', ''), '')
$$;

create or replace function public.guard_claim() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_host text; v_category text; v_claimed uuid; v_creator uuid;
begin
  -- The owner connection (server jobs, seeds) is trusted.
  if auth.uid() is null then return new; end if;
  if new.item_type = 'app' then
    select public.url_host(url), category, claimed_by into v_host, v_category, v_claimed
      from apps where id = new.item_id;
    if not found then raise exception 'app not found'; end if;
  else
    select public.url_host(a.url), a.category, a.claimed_by, p.creator_id
      into v_host, v_category, v_claimed, v_creator
      from patterns p join screens s on s.id = p.screen_id join apps a on a.id = s.app_id
      where p.id = new.item_id;
    if not found then raise exception 'pattern not found'; end if;
    if v_creator is not null then raise exception 'this pattern is already credited to a creator'; end if;
  end if;
  if v_category = 'studio' then raise exception 'studio work cannot be claimed'; end if;
  if v_claimed is not null then raise exception 'this work is already claimed'; end if;
  if v_host is null or not (v_host = new.domain or v_host like '%.' || new.domain) then
    raise exception 'the claim domain must be the site''s own domain (%)', v_host;
  end if;
  return new;
end $$;
revoke all on function public.guard_claim() from public, anon, authenticated;
create trigger claims_guard before insert on public.claims
  for each row execute function public.guard_claim();
