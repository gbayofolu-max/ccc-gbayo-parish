begin;

alter table public.admin_users
  drop constraint admin_users_role_check;

alter table public.admin_users
  add constraint admin_users_role_check
  check (role in ('admin', 'operator', 'preacher'));

commit;
