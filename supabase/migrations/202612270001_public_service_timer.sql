create table if not exists public.presentation_timer (
  id integer primary key check (id = 1),
  visible boolean not null default false,
  minutes integer not null default 30 check (minutes between 1 and 240),
  elapsed bigint not null default 0 check (elapsed >= 0),
  started_at bigint,
  updated_at timestamptz not null default now()
);

alter table public.presentation_timer enable row level security;

revoke all on public.presentation_timer from anon, authenticated;
grant all on public.presentation_timer to service_role;

insert into public.presentation_timer (id)
values (1)
on conflict (id) do nothing;
