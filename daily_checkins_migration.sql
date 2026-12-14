-- Run once in Supabase SQL Editor before deploying the daily check-in app update.
-- Existing weekly check-in rows remain in public.checkins.
alter table public.checkins add column if not exists photo_path text;
create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  checked_on date not null default current_date,
  body_weight numeric(5,1),
  steps int check (steps is null or steps >= 0),
  feeling text check (feeling is null or feeling in ('Great', 'Good', 'Okay', 'Tired', 'Low')),
  notes text,
  photo_path text,
  created_at timestamptz not null default now(),
  unique (user_id, checked_on)
);
alter table public.daily_checkins enable row level security;
drop policy if exists "own rows" on public.daily_checkins;
create policy "own rows" on public.daily_checkins for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Carry each existing weekly check-in across on its recorded date.
insert into public.daily_checkins (user_id, checked_on, body_weight, steps, notes, photo_path)
select user_id, checked_on, body_weight, steps, notes, photo_path
from public.checkins
on conflict (user_id, checked_on) do nothing;
