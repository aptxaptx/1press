-- Community lane (P9-01): public save and vote counts per item. Saves are private rows (saves_own),
-- so counts come from a view that runs with owner rights, like item_stats.
create or replace view public.item_social as
  select item_type, item_id, sum(saves)::int as saves, sum(votes)::int as votes
  from (
    select item_type, item_id, count(*) as saves, 0::bigint as votes from public.saves group by item_type, item_id
    union all
    select item_type, item_id, 0, sum(value)::bigint from public.votes group by item_type, item_id
  ) x
  group by item_type, item_id;
grant select on public.item_social to anon, authenticated, service_role;
