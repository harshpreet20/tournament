-- tournament_registrations: the player registry for a tournament.
--
-- A registered player is NOT required to have a platform account — see
-- docs/architecture.md §6. linked_profile_id is an optional bridge to a
-- real account, set later if/when the player claims their history.

create extension if not exists citext with schema public;

create type public.registration_status as enum (
  'pending',
  'confirmed',
  'waitlisted',
  'withdrawn'
);

create type public.registration_source as enum (
  'manual',
  'csv_upload',
  'excel_upload'
);

create table public.tournament_registrations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  email public.citext,
  phone text,
  category text not null check (char_length(category) between 1 and 80),
  partner_registration_id uuid references public.tournament_registrations (id) on delete set null,
  seed integer check (seed is null or seed > 0),
  status public.registration_status not null default 'pending',
  source public.registration_source not null default 'manual',
  import_batch_id uuid,
  linked_profile_id uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint tournament_registrations_partner_not_self
    check (partner_registration_id is null or partner_registration_id <> id)
);

comment on table public.tournament_registrations is
  'Player registry for a tournament. Players need no platform account — linked_profile_id is set only once/if a player claims this registration. Soft-deleted via deleted_at; withdrawal is a status change, not a delete.';

-- Primary duplicate guard: one non-deleted registration per email per
-- tournament. Fuzzy duplicate *detection* (name/phone similarity) is an
-- application-level warning, not a hard constraint — see
-- features/registrations/utils.ts.
create unique index tournament_registrations_tournament_email_unique
  on public.tournament_registrations (tournament_id, email)
  where email is not null and deleted_at is null;

create index tournament_registrations_tournament_id_idx
  on public.tournament_registrations (tournament_id);
create index tournament_registrations_tournament_status_idx
  on public.tournament_registrations (tournament_id, status);
create index tournament_registrations_import_batch_idx
  on public.tournament_registrations (import_batch_id)
  where import_batch_id is not null;

create trigger set_tournament_registrations_updated_at
  before update on public.tournament_registrations
  for each row
  execute function public.set_updated_at();

alter table public.tournament_registrations enable row level security;

-- SELECT: tournament staff (organizer/referee/court_manager), platform
-- admins, or the player themselves once linked to a profile.
create policy "tournament staff and the linked player can view registrations"
  on public.tournament_registrations
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      public.has_tournament_role(tournament_id, array['organizer', 'referee', 'court_manager']::public.app_role[])
      or public.is_platform_admin()
      or linked_profile_id = auth.uid()
    )
  );

-- INSERT/UPDATE: organizer of the tournament or a platform admin.
-- Referees/court managers can see the roster but not edit it —
-- registration is an organizer responsibility.
create policy "organizers and admins can register players"
  on public.tournament_registrations
  for insert
  to authenticated
  with check (
    public.has_tournament_role(tournament_id, array['organizer']::public.app_role[])
    or public.is_platform_admin()
  );

create policy "organizers and admins can update registrations"
  on public.tournament_registrations
  for update
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer']::public.app_role[])
    or public.is_platform_admin()
  )
  with check (
    public.has_tournament_role(tournament_id, array['organizer']::public.app_role[])
    or public.is_platform_admin()
  );

create trigger audit_tournament_registrations_changes
  after insert or update or delete on public.tournament_registrations
  for each row
  execute function public.audit_row_change();
