-- Community lane: drafts for the design system editor (P6-05).
-- Versions are immutable, so unpublished edits live on the system row as one jsonb draft
-- ({ tokens, components, rules, prompt }). Owners of an approved public system cannot update
-- that row under RLS (systems_owner_update), so drafts and details go through a checked function
-- that touches only name, description and draft (D-community-02: approved systems keep evolving
-- without a new review; curators can unpublish).

alter table public.systems add column if not exists draft jsonb;

create or replace function public.save_system_draft(
  p_system uuid, p_name text, p_description text, p_draft jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.systems;
begin
  if auth.uid() is null then
    raise exception 'sign in to edit a system' using errcode = '42501';
  end if;
  select * into s from public.systems where id = p_system for update;
  if not found then
    raise exception 'system not found' using errcode = 'P0002';
  end if;
  if s.owner_id is distinct from auth.uid() and not public.is_curator() then
    raise exception 'only the owner or a curator can edit this system' using errcode = '42501';
  end if;
  if coalesce(btrim(p_name), '') = '' or length(p_name) > 80 then
    raise exception 'name must be 1 to 80 characters' using errcode = '22023';
  end if;
  if p_description is not null and length(p_description) > 300 then
    raise exception 'description must be at most 300 characters' using errcode = '22023';
  end if;
  if p_draft is not null and jsonb_typeof(p_draft) is distinct from 'object' then
    raise exception 'draft must be an object' using errcode = '22023';
  end if;
  update public.systems
    set name = btrim(p_name), description = nullif(btrim(coalesce(p_description, '')), ''),
      draft = p_draft, updated_at = now()
    where id = p_system;
end $$;
revoke all on function public.save_system_draft(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_system_draft(uuid, text, text, jsonb) to authenticated, service_role;
