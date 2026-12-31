begin;

alter table public.sermon_deck_workspaces
  add column workspace_type text not null default 'preacher'
    check (workspace_type in ('preacher', 'presenter')),
  add column body_text text;

create index sermon_deck_workspaces_owner_type_updated_idx
  on public.sermon_deck_workspaces (
    assigned_to,
    workspace_type,
    updated_at desc
  );

commit;
