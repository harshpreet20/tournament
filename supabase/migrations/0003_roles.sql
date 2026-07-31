-- app_role + user_roles: authorization model.
--
-- `player` and `spectator`/`guest` are intentionally NOT modeled here —
-- see docs/architecture.md §4 and §6. Only roles that grant elevated
-- write access are stored as rows.
--
-- tournament_id has no FK constraint yet (public.tournaments doesn't
-- exist until 0004_tournaments.sql); the constraint is added at the end
-- of that migration to avoid a circular table dependency.

create type public.app_role as enum (
  'platform_admin',
  'organizer',
  'referee',
  'court_manager'
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tournament_id uuid,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  constraint user_roles_unique unique (user_id, tournament_id, role),
  constraint user_roles_admin_is_global
    check (role <> 'platform_admin' or tournament_id is null),
  constraint user_roles_scoped_roles_require_tournament
    check (role = 'platform_admin' or tournament_id is not null)
);

comment on table public.user_roles is
  'Tournament-scoped (or, for platform_admin, global) role grants. Rows are only ever written server-side via SECURITY DEFINER functions/triggers, never directly by client requests, to prevent privilege escalation.';

create index user_roles_user_id_idx on public.user_roles (user_id);
create index user_roles_tournament_role_idx on public.user_roles (tournament_id, role);

alter table public.user_roles enable row level security;

-- A user may see their own role grants. No client INSERT/UPDATE/DELETE
-- policy exists — writes happen only via SECURITY DEFINER triggers.
create policy "users can read their own role grants"
  on public.user_roles
  for select
  to authenticated
  using (user_id = auth.uid());

-- Helper functions used throughout RLS policies across the schema.
-- SECURITY DEFINER + pinned search_path so they can read user_roles
-- (which has no client-facing broad SELECT policy) without RLS
-- recursion, and can't be hijacked via a malicious search_path.

create function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'platform_admin'
  );
$$;

comment on function public.is_platform_admin() is
  'True if the current auth.uid() holds the global platform_admin role. Used by RLS policies across the schema.';

create function public.has_tournament_role(p_tournament_id uuid, p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and tournament_id = p_tournament_id
      and role = any (p_roles)
  );
$$;

comment on function public.has_tournament_role(uuid, public.app_role[]) is
  'True if the current auth.uid() holds any of p_roles scoped to p_tournament_id. Used by RLS policies on tournament-owned tables.';
