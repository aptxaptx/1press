-- Community lane: curator review of design systems (section 19: systems always need a curator).
-- A system in 'review' is approved (published, logged in the featuring log), sent back as a draft
-- with a note, or rejected. The owner gets a review notification with itemType 'system'.

alter table public.systems add column if not exists review_note text;

create or replace function public.review_system(p_id uuid, p_decision text, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare s record; v_status text; v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.is_curator() then raise exception 'only curators review systems'; end if;
  if p_decision not in ('approve', 'changes', 'reject') then raise exception 'unknown decision %', p_decision; end if;
  select * into s from systems where id = p_id for update;
  if s is null then raise exception 'system not found'; end if;
  if s.status <> 'review' then raise exception 'system is not in review'; end if;
  if p_decision <> 'approve' and v_reason is null then raise exception 'a reason is required'; end if;
  if p_decision = 'approve' and s.current_version_id is null then raise exception 'system has no version'; end if;
  v_status := case p_decision when 'approve' then 'published' when 'changes' then 'draft' else 'rejected' end;
  update systems set status = v_status,
    review_note = case when p_decision = 'approve' then null else v_reason end,
    updated_at = now()
    where id = p_id;
  if p_decision <> 'changes' then
    insert into featuring_log (item_type, item_id, action, reason, curator_id)
      values ('system', p_id, case p_decision when 'approve' then 'approved' else 'rejected' end, v_reason, auth.uid());
  end if;
  if s.owner_id is not null then
    perform public.notify(s.owner_id,
      case p_decision when 'approve' then 'pattern_approved' when 'changes' then 'pattern_changes' else 'pattern_rejected' end,
      jsonb_build_object('itemType', 'system', 'itemId', p_id, 'title', s.name, 'slug', s.slug, 'reason', v_reason));
  end if;
  return v_status;
end $$;
revoke all on function public.review_system(uuid, text, text) from public, anon;
grant execute on function public.review_system(uuid, text, text) to authenticated;
