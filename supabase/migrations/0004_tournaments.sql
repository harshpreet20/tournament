-- tournaments: the core tenant entity every future module hangs off.

create type public.tournament_format as enum (
  'single_elimination',
  'double_elimination',
  'round_robin',
  'swiss',
  'league',
  'group_stage'
);

create type public.tournament_status as enum (
  'draft',
  'registration_open',
  'scheduled',
  'live',
  'paused',
  'completed',
  'cancelled'
);

create type public.tournament_visibility as enum (
  'public',
  'private',
  'unlisted'
);

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users (id) on delete restrict,
  name text not null check (char_length(name) between 3 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  format public.tournament_format not null,
  status public.tournament_status not null default 'draft',
  visibility public.tournament_visibility not null default 'public',
  venue text,
  description text,
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint tournaments_dates_valid check (end_date >= start_date)
);

comment on table public.tournaments is
  'The core tenant entity. Every other module (fixtures, courts, scoring, ratings) is scoped to a tournament_id. Soft-deleted via deleted_at, never hard-deleted.';

create index tournaments_organizer_id_idx on public.tournaments (organizer_id);
create index tournaments_status_idx on public.tournaments (status);
create index tournaments_public_listing_idx
  on public.tournaments (visibility, status)
  where deleted_at is null;

-- Now that public.tournaments exists, close the loop on user_roles.
alter table public.user_roles
  add constraint user_roles_tournament_id_fkey
  foreign key (tournament_id) references public.tournaments (id) on delete cascade;

create trigger set_tournaments_updated_at
  before update on public.tournaments
  for each row
  execute function public.set_updated_at();

alter table public.tournaments enable row level security;

-- SELECT: visible if not soft-deleted AND (public, or the caller is the
-- organizer, or the caller holds any role scoped to the tournament, or
-- the caller is a platform admin).
create policy "tournaments are visible per visibility and role"
  on public.tournaments
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      visibility = 'public'
      or organizer_id = auth.uid()
      or public.has_tournament_role(id, array['organizer', 'referee', 'court_manager']::public.app_role[])
      or public.is_platform_admin()
    )
  );

-- Guests (anon) may only see public, non-deleted tournaments — powers
-- the spectator surface.
create policy "guests can view public tournaments"
  on public.tournaments
  for select
  to anon
  using (deleted_at is null and visibility = 'public');

-- INSERT: any authenticated user may create a tournament, but only as
-- themselves — you cannot create a tournament on someone else's behalf.
create policy "authenticated users can create their own tournament"
  on public.tournaments
  for insert
  to authenticated
  with check (organizer_id = auth.uid());

-- UPDATE (including the soft-delete path, which is just deleted_at
-- being set): organizer of the row, or a platform admin.
create policy "organizers and admins can update their tournament"
  on public.tournaments
  for update
  to authenticated
  using (organizer_id = auth.uid() or public.is_platform_admin())
  with check (organizer_id = auth.uid() or public.is_platform_admin());

-- Automatically grant the creator the organizer role scoped to the new
-- tournament, so INSERT + role grant happen atomically without a
-- client-writable user_roles policy.
create function public.grant_organizer_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.user_roles (user_id, tournament_id, role)
  values (new.organizer_id, new.id, 'organizer')
  on conflict on constraint user_roles_unique do nothing;
  return new;
end;
$$;

create trigger on_tournament_created_grant_organizer
  after insert on public.tournaments
  for each row
  execute function public.grant_organizer_role();
