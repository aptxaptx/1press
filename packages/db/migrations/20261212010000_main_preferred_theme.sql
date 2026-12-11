-- Main: the theme a page shows by default (P5-07). Light when the page has a light capture,
-- otherwise dark, so dark-only sites (Raycast) appear in the library, hubs and sitemaps instead
-- of vanishing from every light-by-default view.
create or replace view public.library_pages with (security_invoker = true) as
select distinct on (s.app_id, coalesce(s.page_url, s.id::text), s.theme) s.*,
  (s.theme = 'light' or not exists (
    select 1 from public.screens o
    where o.app_id = s.app_id and coalesce(o.page_url, o.id::text) = coalesce(s.page_url, s.id::text)
      and o.theme = 'light' and o.status = s.status
  )) as preferred
from public.screens s
order by s.app_id, coalesce(s.page_url, s.id::text), s.theme, s.viewport desc nulls last, s.captured_at desc;

grant select on public.library_pages to anon, authenticated, service_role;
