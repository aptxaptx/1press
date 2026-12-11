-- Press spend for /admin (P4-10). presses.cost_cents is not granted to authenticated, so admins
-- read the 7 and 30 day totals through this function, which checks the admin role itself.
create or replace function public.admin_press_spend()
returns table (d7 float8, d30 float8)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(cost_cents) filter (where created_at > now() - interval '7 days'), 0)::float8,
         coalesce(sum(cost_cents), 0)::float8
  from public.presses
  where created_at > now() - interval '30 days' and public.is_admin();
$$;
revoke all on function public.admin_press_spend() from public, anon;
grant execute on function public.admin_press_spend() to authenticated;
