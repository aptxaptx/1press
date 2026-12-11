-- Community lane: brand builder state (P10-01 to P10-04).
-- 0001 brands keeps the generated parts (palette, type, logo_svgs, voice, sliders, system_id).
-- These columns hold what makes generation reproducible, so the browser and the server rebuild
-- the exact same brand from (brief, pick colors, variants, sliders). RLS stays brands_own (0002).

alter table public.brands
  add column if not exists variants jsonb not null default '{}',
  add column if not exists pick_colors text[] not null default '{}',
  add column if not exists generated_at timestamptz,
  add column if not exists shipped_at timestamptz;

alter table public.brands
  add constraint brands_taste_picks_max check (cardinality(taste_pick_ids) <= 10),
  add constraint brands_pick_colors_max check (cardinality(pick_colors) <= 40);

create index if not exists brands_owner_idx on public.brands (owner_id, updated_at desc);

-- A brand may only point at a system its owner owns.
create or replace function public.check_brand_system() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.system_id is not null and (tg_op = 'INSERT' or new.system_id is distinct from old.system_id)
    and not exists (select 1 from public.systems s where s.id = new.system_id and s.owner_id = new.owner_id) then
    raise exception 'a brand can only link a system its owner owns' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists brands_check_system on public.brands;
create trigger brands_check_system before insert or update of system_id on public.brands
  for each row execute function public.check_brand_system();
