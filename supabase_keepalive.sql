-- Keep-alive counter. Run once in Supabase (SQL Editor -> New query -> paste -> Run).
-- A scheduled GitHub workflow calls keepalive_ping() every day. Each call writes to the
-- database (adds 1 to a counter), so the project always counts as active.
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
