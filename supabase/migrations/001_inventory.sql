create table if not exists public.inventory_workspace (
  id integer primary key check (id = 1),
  version bigint not null default 0,
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object')
);

alter table public.inventory_workspace enable row level security;
revoke all on table public.inventory_workspace from public, anon, authenticated;
grant select, insert, update on table public.inventory_workspace to service_role;

insert into public.inventory_workspace (id) values (1) on conflict do nothing;
