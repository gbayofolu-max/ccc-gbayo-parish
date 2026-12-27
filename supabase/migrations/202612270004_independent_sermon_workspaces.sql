begin;

alter table public.sermon_deck_workspaces
  drop constraint sermon_deck_workspaces_sermon_id_fkey;

create sequence public.preacher_workspace_ids
  as bigint
  increment by -1
  minvalue -9007199254740991
  maxvalue -1
  start with -1
  no cycle;

alter table public.sermon_deck_workspaces
  alter column sermon_id
    set default nextval('public.preacher_workspace_ids'),
  add column title text,
  add column theme text,
  add column first_lesson text,
  add column second_lesson text,
  add column outline text;

revoke all on sequence public.preacher_workspace_ids
  from public, anon, authenticated;
grant usage, select on sequence public.preacher_workspace_ids
  to service_role;

commit;
