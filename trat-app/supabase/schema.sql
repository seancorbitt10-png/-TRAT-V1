-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- One row per person holds their saved businesses, chat and drafts. Row-level security means a person can only ever read or write their own row.
create table if not exists public.app_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

drop policy if exists "own row read" on public.app_state;
drop policy if exists "own row insert" on public.app_state;
drop policy if exists "own row update" on public.app_state;
drop policy if exists "own row delete" on public.app_state;

create policy "own row read" on public.app_state for select using (auth.uid() = user_id);
create policy "own row insert" on public.app_state for insert with check (auth.uid() = user_id);
create policy "own row update" on public.app_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own row delete" on public.app_state for delete using (auth.uid() = user_id);

-- Stop one row from growing without limit (about 1 MB).
alter table public.app_state drop constraint if exists app_state_size;
alter table public.app_state add constraint app_state_size check (pg_column_size(state) < 1000000);
