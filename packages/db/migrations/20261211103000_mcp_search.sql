-- mcp lane: helpers for the Rust search service (P1-20).

-- RGB distance between two #rrggbb colors (0 to 442); null when either is malformed.
create or replace function public.hex_rgb_dist(a text, b text) returns int
language sql immutable parallel safe as $$
  select case
    when a ~* '^#[0-9a-f]{6}$' and b ~* '^#[0-9a-f]{6}$' then
      sqrt(
        power(('x' || substr(a, 2, 2))::bit(8)::int - ('x' || substr(b, 2, 2))::bit(8)::int, 2) +
        power(('x' || substr(a, 4, 2))::bit(8)::int - ('x' || substr(b, 4, 2))::bit(8)::int, 2) +
        power(('x' || substr(a, 6, 2))::bit(8)::int - ('x' || substr(b, 6, 2))::bit(8)::int, 2)
      )::int
  end
$$;

-- True when any color in the list is within max_dist of the target color.
create or replace function public.colors_near(colors text[], target text, max_dist int) returns boolean
language sql immutable parallel safe as $$
  select exists (select 1 from unnest(colors) c where public.hex_rgb_dist(c, target) <= max_dist)
$$;

-- Flow membership lookups for the flow_type filter.
create index if not exists flows_screen_ids_idx on public.flows using gin (screen_ids);
create index if not exists screens_styles_idx on public.screens using gin (styles);
