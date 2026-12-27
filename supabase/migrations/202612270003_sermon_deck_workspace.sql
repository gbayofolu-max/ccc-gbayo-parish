create table public.sermon_deck_workspaces (
  sermon_id bigint primary key
    references public.sermons(id) on delete cascade,
  assigned_to uuid not null
    references auth.users(id),
  assigned_by uuid not null
    references auth.users(id),
  slides jsonb not null default '[]'::jsonb
    check (jsonb_typeof(slides) = 'array'),
  private_notes jsonb not null default '{}'::jsonb
    check (jsonb_typeof(private_notes) = 'object'),
  review_status text not null default 'draft'
    check (review_status in ('draft', 'approved')),
  revision integer not null default 1 check (revision > 0),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (review_status = 'draft' and approved_at is null)
    or
    (review_status = 'approved' and approved_at is not null)
  )
);

create index sermon_deck_workspaces_assigned_to_idx
  on public.sermon_deck_workspaces(assigned_to);

alter table public.sermon_deck_workspaces
  enable row level security;

revoke all on public.sermon_deck_workspaces
  from anon, authenticated;

grant select, insert, update, delete
  on public.sermon_deck_workspaces to service_role;
