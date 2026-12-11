-- Engine lane: score stage (P4-06). Taste marks, curator-rubric scores and the route each screen
-- takes: reference (under 60, never featured), library, or candidate (sent to curators).
alter table public.screens
  add column if not exists taste_marks jsonb not null default '[]',
  add column if not exists rubric jsonb,
  add column if not exists rubric_avg real,
  add column if not exists rubric_model text,
  add column if not exists rubric_note text,
  add column if not exists score_route text not null default 'library'
    check (score_route in ('reference', 'library', 'candidate'));
create index if not exists screens_candidates_idx on public.screens (rubric_avg desc)
  where score_route = 'candidate';
