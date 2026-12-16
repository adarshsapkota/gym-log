create table if not exists public.muscles (
  id text primary key,
  name text not null,
  aliases text[] not null default '{}',
  view text not null check (view in ('front','back')),
  description text
);

alter table public.muscles
  add column if not exists regions jsonb not null default '[]'::jsonb;

-- The existing Gym Log app already uses public.exercises for personal workout plans.
-- Keep the public catalog in its own table to avoid changing that app schema.
create table if not exists public.muscle_exercises (
  id uuid primary key default gen_random_uuid(),
  muscle_id text not null references public.muscles(id) on delete cascade,
  name text not null,
  is_best boolean not null default false,
  difficulty text not null check (difficulty in ('Beginner','Intermediate','Advanced')),
  equipment text not null,
  sets_reps text,
  secondary_muscles text[] not null default '{}',
  tip text,
  rank int not null default 100
);

create unique index if not exists one_best_per_muscle on public.muscle_exercises (muscle_id) where is_best;
create index if not exists muscle_exercises_muscle_rank on public.muscle_exercises (muscle_id, rank);

alter table public.muscles enable row level security;
alter table public.muscle_exercises enable row level security;
drop policy if exists "Public can read muscles" on public.muscles;
create policy "Public can read muscles" on public.muscles for select to anon, authenticated using (true);
drop policy if exists "Public can read muscle exercises" on public.muscle_exercises;
create policy "Public can read muscle exercises" on public.muscle_exercises for select to anon, authenticated using (true);
