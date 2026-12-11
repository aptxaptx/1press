-- Community lane: design system versions, forks and version-aware pulls (P6-05, P6-06, P6-07).
-- system_versions stay immutable: 0002_rls.sql has no update or delete policy for them on purpose.

-- Guard credit columns on systems. Owners may edit their own rows (0002 systems_owner_update), but
-- only curators may change who a system credits or where it was forked from, so a fork can never
-- drop the link to its original. Runs as the caller, so the forked_from check sees only systems
-- the caller can read.
create or replace function public.guard_system_credit() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or public.is_curator() then return new; end if;
  if tg_op = 'INSERT' then
    if new.creator_id is not null and new.creator_id <> auth.uid() then
      raise exception 'creator_id must be you' using errcode = '42501';
    end if;
    if new.forked_from is not null then
      if new.source <> 'fork' then
        raise exception 'only forks may set forked_from' using errcode = '42501';
      end if;
      if not exists (select 1 from public.systems s where s.id = new.forked_from) then
        raise exception 'original system not found' using errcode = '42501';
      end if;
    elsif new.source = 'fork' then
      raise exception 'a fork needs forked_from' using errcode = '42501';
    end if;
  else
    -- Deleting an original clears forked_from on its forks through the foreign key action,
    -- which runs as a nested trigger. Allow exactly that.
    if pg_trigger_depth() > 1 and new.forked_from is null and old.forked_from is not null
      and new.creator_id is not distinct from old.creator_id and new.source = old.source then
      return new;
    end if;
    if new.creator_id is distinct from old.creator_id
      or new.forked_from is distinct from old.forked_from
      or new.source is distinct from old.source then
      raise exception 'only curators can change credit on a system' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger systems_guard_credit before insert or update on public.systems
  for each row execute function public.guard_system_credit();

-- Version must point at a row of the same system.
create or replace function public.check_system_current_version() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.current_version_id is not null and new.current_version_id is distinct from old.current_version_id
    and not exists (select 1 from public.system_versions v where v.id = new.current_version_id and v.system_id = new.id) then
    raise exception 'current_version_id must be a version of this system' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger systems_check_current_version before update of current_version_id on public.systems
  for each row execute function public.check_system_current_version();

-- Publish the next version of a system and make it current. Owners and curators only.
-- Security definer because owners of an approved public system cannot update that row under RLS
-- (systems_owner_update); the function checks ownership itself and touches only the version
-- columns. Re-review of new versions is a curator decision handled in the queue, not here.
create or replace function public.publish_system_version(
  p_system uuid, p_tokens jsonb, p_components jsonb, p_rules jsonb, p_prompt text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.systems;
  next_version int;
  vid uuid;
begin
  if auth.uid() is null then
    raise exception 'sign in to publish a system' using errcode = '42501';
  end if;
  select * into s from public.systems where id = p_system for update;
  if not found then
    raise exception 'system not found' using errcode = 'P0002';
  end if;
  if s.owner_id is distinct from auth.uid() and not public.is_curator() then
    raise exception 'only the owner or a curator can publish this system' using errcode = '42501';
  end if;
  if jsonb_typeof(p_tokens) is distinct from 'object' then
    raise exception 'tokens must be an object' using errcode = '22023';
  end if;
  if jsonb_typeof(p_components) is distinct from 'array' then
    raise exception 'components must be a list' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rules) is distinct from 'array' then
    raise exception 'rules must be a list' using errcode = '22023';
  end if;
  if coalesce(btrim(p_prompt), '') = '' then
    raise exception 'prompt is required' using errcode = '22023';
  end if;

  select coalesce(max(version), 0) + 1 into next_version
    from public.system_versions where system_id = p_system;
  insert into public.system_versions (system_id, version, tokens, components, rules, prompt)
    values (p_system, next_version, p_tokens, p_components, p_rules, p_prompt)
    returning id into vid;
  update public.systems set current_version_id = vid, updated_at = now() where id = p_system;
  return vid;
end $$;
revoke all on function public.publish_system_version(uuid, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function public.publish_system_version(uuid, jsonb, jsonb, jsonb, text) to authenticated, service_role;

-- Fork a system the caller can read into a new private system they own. Runs as the caller, so
-- row-level security decides what can be forked and every insert passes the normal policies.
create or replace function public.fork_system(p_system uuid, p_slug text, p_name text) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  src public.systems;
  v public.system_versions;
  new_id uuid;
  new_vid uuid;
begin
  if auth.uid() is null then
    raise exception 'sign in to fork a system' using errcode = '42501';
  end if;
  select * into src from public.systems where id = p_system;
  if not found then
    raise exception 'system not found' using errcode = 'P0002';
  end if;
  select * into v from public.system_versions where id = src.current_version_id;
  if not found then
    raise exception 'this system has no published version to fork' using errcode = 'P0002';
  end if;

  insert into public.systems (slug, name, description, owner_id, creator_id, source, visibility, status, forked_from)
    values (p_slug, coalesce(nullif(btrim(p_name), ''), src.name), src.description, auth.uid(), auth.uid(),
      'fork', 'private', 'published', src.id)
    returning id into new_id;
  insert into public.system_versions (system_id, version, tokens, components, rules, prompt)
    values (new_id, 1, v.tokens, v.components, v.rules, v.prompt)
    returning id into new_vid;
  update public.systems set current_version_id = new_vid where id = new_id;
  return new_id;
end $$;
revoke all on function public.fork_system(uuid, text, text) from public, anon;
grant execute on function public.fork_system(uuid, text, text) to authenticated, service_role;

-- Log a pull of a system with the version that was pulled (current version unless one is given)
-- and the system's creator, so creator stats and version history stay exact. Runs as the caller:
-- the system must be readable and pulls_insert applies. Returns the version id recorded.
create or replace function public.log_system_pull(
  p_system uuid, p_source text, p_client text default null, p_version uuid default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  s public.systems;
  vid uuid;
begin
  select * into s from public.systems where id = p_system;
  if not found then
    raise exception 'system not found' using errcode = 'P0002';
  end if;
  vid := coalesce(p_version, s.current_version_id);
  if vid is null or not exists (select 1 from public.system_versions where id = vid and system_id = p_system) then
    raise exception 'version not found for this system' using errcode = 'P0002';
  end if;
  insert into public.pulls (item_type, item_id, version_id, creator_id, user_id, source, client)
    values ('system', p_system, vid, s.creator_id, auth.uid(), p_source, p_client);
  return vid;
end $$;
revoke all on function public.log_system_pull(uuid, text, text, uuid) from public;
grant execute on function public.log_system_pull(uuid, text, text, uuid) to anon, authenticated, service_role;

-- Public forks of each system, for the "forks" list on /s/[slug]. Runs with the caller's rights
-- and filters to public, published forks, so private forks never show.
create or replace view public.system_forks with (security_invoker = true) as
  select f.forked_from as original_id,
    f.id, f.slug, f.name, f.owner_id,
    p.handle as owner_handle,
    f.current_version_id,
    f.created_at
  from public.systems f
  left join public.profiles p on p.id = f.owner_id
  where f.forked_from is not null and f.visibility = 'public' and f.status = 'published';
grant select on public.system_forks to anon, authenticated, service_role;

create index if not exists systems_forked_from_idx on public.systems (forked_from);
create index if not exists pulls_version_idx on public.pulls (version_id) where version_id is not null;
