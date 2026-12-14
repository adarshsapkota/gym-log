-- Gym Log: run this once in Supabase (SQL Editor -> New query -> paste -> Run).
-- Every table is locked to the signed-in user with row level security.

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  start_date date not null default current_date
);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day int not null check (day between 1 and 6),
  day_name text not null,
  position int not null default 0,
  name text not null,
  target text,
  kind text not null default 'lift' check (kind in ('lift', 'timed')),
  superset_with uuid references public.exercises(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.exercises
  add column if not exists superset_with uuid references public.exercises(id) on delete set null;

create table if not exists public.logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  week int not null,
  logged_on date not null default current_date,
  sets jsonb not null default '[]'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  unique (exercise_id, week)
);

create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week int not null,
  checked_on date not null default current_date,
  body_weight numeric(5,1),
  steps int,
  days_trained int,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, week)
);

-- Daily wellness entries; the older weekly checkins table is retained for existing data.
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

create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  week int,
  kind text not null check (kind in ('photo', 'video')),
  path text not null,
  created_at timestamptz not null default now()
);

create index if not exists logs_exercise_idx on public.logs (exercise_id);
create index if not exists media_exercise_idx on public.media (exercise_id);

-- Row level security: each person only sees and edits their own rows.
alter table public.settings  enable row level security;
alter table public.exercises enable row level security;
alter table public.logs      enable row level security;
alter table public.checkins  enable row level security;
alter table public.daily_checkins enable row level security;
alter table public.media     enable row level security;

drop policy if exists "own rows" on public.settings;
drop policy if exists "own rows" on public.exercises;
drop policy if exists "own rows" on public.logs;
drop policy if exists "own rows" on public.checkins;
drop policy if exists "own rows" on public.daily_checkins;
drop policy if exists "own rows" on public.media;

create policy "own rows" on public.settings  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.exercises for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.logs      for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.checkins  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.daily_checkins for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.media     for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Private storage bucket for workout photos and videos (files live under <your user id>/...).
insert into storage.buckets (id, name, public)
values ('workout-media', 'workout-media', false)
on conflict (id) do nothing;

drop policy if exists "media read own"   on storage.objects;
drop policy if exists "media upload own" on storage.objects;
drop policy if exists "media delete own" on storage.objects;

create policy "media read own" on storage.objects for select to authenticated
  using (bucket_id = 'workout-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "media upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'workout-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "media delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'workout-media' and (storage.foldername(name))[1] = auth.uid()::text);


-- ===== Keep-alive counter (see SETUP.md, Part 4) =====
-- Already ran supabase_setup.sql? It now includes this too; running it again is harmless.

create table if not exists public.keepalive (
  id int primary key default 1 check (id = 1),
  pings bigint not null default 0,
  last_ping timestamptz not null default now()
);

insert into public.keepalive (id) values (1) on conflict (id) do nothing;

-- Locked down: nobody can read or edit the table directly, only call the function below.
alter table public.keepalive enable row level security;

create or replace function public.keepalive_ping()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare n bigint;
begin
  update public.keepalive set pings = pings + 1, last_ping = now() where id = 1 returning pings into n;
  return n;
end;
$$;

revoke all on function public.keepalive_ping() from public;
grant execute on function public.keepalive_ping() to anon, authenticated;
