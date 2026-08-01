-- courts: physical courts available at a tournament, plus the
-- match-to-court assignment link on `matches`.

create type public.court_status as enum ('available', 'paused', 'closed');

create table public.courts (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  status public.court_status not null default 'available',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courts_tournament_name_unique unique (tournament_id, name)
);

comment on table public.courts is
  'Physical courts available at a tournament. matches.court_id links a ready match to one — see docs/database.md §4c.';

create index courts_tournament_id_idx on public.courts (tournament_id);

create trigger set_courts_updated_at
  before update on public.courts
  for each row
  execute function public.set_updated_at();

alter table public.courts enable row level security;

create policy "tournament staff and admins can view courts"
  on public.courts
  for select
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer', 'referee', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  );

-- Adding/removing a physical court is tournament setup — organizer/admin only.
create policy "organizers and admins can create courts"
  on public.courts
  for insert
  to authenticated
  with check (
    public.has_tournament_role(tournament_id, array['organizer']::public.app_role[])
    or public.is_platform_admin()
  );

create policy "organizers and admins can delete courts"
  on public.courts
  for delete
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer']::public.app_role[])
    or public.is_platform_admin()
  );

-- Pausing/resuming a court is day-of operation — this is what the
-- court_manager role exists for.
create policy "organizers, court managers, and admins can update courts"
  on public.courts
  for update
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  )
  with check (
    public.has_tournament_role(tournament_id, array['organizer', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  );

create trigger audit_courts_changes
  after insert or update or delete on public.courts
  for each row
  execute function public.audit_row_change();

-- Link matches to the court they're assigned to.
alter table public.matches
  add column court_id uuid references public.courts (id) on delete set null,
  add column assigned_at timestamptz;

create index matches_court_id_idx on public.matches (court_id) where court_id is not null;

-- Widen the Milestone 3 matches UPDATE policy to include court_manager:
-- court assignment and walkover decisions are written through `matches`
-- (court_id, winner_registration_id, status), which is exactly the
-- day-of job a court manager exists to do. INSERT/DELETE on matches
-- (fixture generation/regeneration) stay organizer/admin only.
drop policy "organizers and admins can update matches" on public.matches;

create policy "organizers, court managers, and admins can update matches"
  on public.matches
  for update
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  )
  with check (
    public.has_tournament_role(tournament_id, array['organizer', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  );
