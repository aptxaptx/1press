-- Engine lane: gold set tooling (P4-11). Human labels for up to 1,000 screens and the accuracy of
-- each tagging model run against them (section 19).
create table if not exists public.gold_labels (
  screen_id uuid primary key references public.screens (id) on delete cascade,
  screen_type text not null,
  ui_elements text[] not null default '{}',
  note text,
  labeled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger gold_labels_touch before update on public.gold_labels
  for each row execute function public.touch_updated_at();
alter table public.gold_labels enable row level security;
create policy gold_labels_curate on public.gold_labels for all using (public.is_curator()) with check (public.is_curator());
grant select, insert, update, delete on public.gold_labels to authenticated;

create table if not exists public.tagging_evals (
  id uuid primary key default gen_random_uuid(),
  tagger text not null,
  model text,
  labels int not null,
  screen_type_accuracy real not null,
  elements_precision real not null,
  elements_recall real not null,
  elements_f1 real not null,
  confusions jsonb not null default '[]',
  cost_cents int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tagging_evals_recent_idx on public.tagging_evals (created_at desc);
alter table public.tagging_evals enable row level security;
create policy tagging_evals_read on public.tagging_evals for select using (public.is_curator());
create policy tagging_evals_admin on public.tagging_evals for all using (public.is_admin()) with check (public.is_admin());
grant select on public.tagging_evals to authenticated;
