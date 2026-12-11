-- Main: library support (P1-24, P1-25). Color search and one card per captured page.

-- Euclidean RGB distance between two #rrggbb colors (0 to 442); null on malformed input.
create or replace function public.hex_dist(a text, b text) returns int
language sql immutable parallel safe as $$
  select case when a ~* '^#[0-9a-f]{6}$' and b ~* '^#[0-9a-f]{6}$' then
    round(sqrt(
      power(('x' || substr(a, 2, 2))::bit(8)::int - ('x' || substr(b, 2, 2))::bit(8)::int, 2) +
      power(('x' || substr(a, 4, 2))::bit(8)::int - ('x' || substr(b, 4, 2))::bit(8)::int, 2) +
      power(('x' || substr(a, 6, 2))::bit(8)::int - ('x' || substr(b, 6, 2))::bit(8)::int, 2)
    ))::int end
$$;

-- One representative screen per captured page and theme: the widest viewport.
-- security_invoker keeps screens RLS in force for whoever queries the view.
create or replace view public.library_pages with (security_invoker = true) as
select distinct on (s.app_id, coalesce(s.page_url, s.id::text), s.theme) s.*
from public.screens s
order by s.app_id, coalesce(s.page_url, s.id::text), s.theme, s.viewport desc nulls last, s.captured_at desc;

grant select on public.library_pages to anon, authenticated, service_role;
