-- Main: library views show current screens only (engine request, P4-07). Screens replaced by a
-- recrawl keep superseded_at and stay in app history (/a/[slug]/history), never in the library,
-- hubs or sitemaps, which all read library_pages.
create or replace view public.library_pages with (security_invoker = true) as
select distinct on (s.app_id, coalesce(s.page_url, s.id::text), s.theme) s.*,
  (s.theme = 'light' or not exists (
    select 1 from public.screens o
    where o.app_id = s.app_id and coalesce(o.page_url, o.id::text) = coalesce(s.page_url, s.id::text)
      and o.theme = 'light' and o.status = s.status and o.superseded_at is null
  )) as preferred
from public.screens s
where s.superseded_at is null
order by s.app_id, coalesce(s.page_url, s.id::text), s.theme, s.viewport desc nulls last, s.captured_at desc;

grant select on public.library_pages to anon, authenticated, service_role;
