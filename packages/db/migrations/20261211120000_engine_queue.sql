-- Engine lane: job queue extras for explorer_jobs (P1-15, D-06).
-- priority: higher runs first among ready jobs. locked_at / locked_by: claim lease for stuck-job recovery.
alter table public.explorer_jobs
  add column if not exists priority int not null default 0,
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by text;

drop index if exists public.explorer_jobs_ready_idx;
create index explorer_jobs_ready_idx on public.explorer_jobs (priority desc, run_after) where status = 'queued';
create index explorer_jobs_running_idx on public.explorer_jobs (locked_at) where status = 'running';
create index explorer_jobs_kind_status_idx on public.explorer_jobs (kind, status);
