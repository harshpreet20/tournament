-- matches: generated fixtures for one category within a tournament.
--
-- Populated only by features/fixtures/engine.ts's pure generation
-- functions, never hand-written. See docs/database.md §4b for the
-- bracket-progression design (next_match_id / next_match_slot).

create type public.match_status as enum ('pending', 'scheduled', 'completed');

create table public.matches (
  id uuid primary key,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  category text not null check (char_length(category) between 1 and 80),
  format public.tournament_format not null,
  round_number integer not null check (round_number >= 1),
  round_name text not null check (char_length(round_name) between 1 and 40),
  sequence_in_round integer not null check (sequence_in_round >= 0),
  registration_id_1 uuid references public.tournament_registrations (id) on delete set null,
  registration_id_2 uuid references public.tournament_registrations (id) on delete set null,
  winner_registration_id uuid references public.tournament_registrations (id) on delete set null,
  is_bye boolean not null default false,
  next_match_id uuid references public.matches (id) on delete set null,
  next_match_slot smallint,
  status public.match_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint matches_next_match_slot_valid check (next_match_slot is null or next_match_slot in (1, 2)),
  constraint matches_players_distinct check (
    registration_id_1 is null or registration_id_2 is null or registration_id_1 <> registration_id_2
  )
);

comment on table public.matches is
  'Generated fixtures for one tournament category. Written only by the fixture-generation engine (single elimination bracket or round robin schedule); never hand-authored. next_match_id/next_match_slot encode single-elimination bracket progression.';

create index matches_tournament_category_idx on public.matches (tournament_id, category);
create index matches_next_match_id_idx on public.matches (next_match_id) where next_match_id is not null;

create trigger set_matches_updated_at
  before update on public.matches
  for each row
  execute function public.set_updated_at();

alter table public.matches enable row level security;

create policy "tournament staff and admins can view matches"
  on public.matches
  for select
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer', 'referee', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  );

create policy "organizers and admins can write matches"
  on public.matches
  for insert
  to authenticated
  with check (
    public.has_tournament_role(tournament_id, array['organizer']::public.app_role[])
    or public.is_platform_admin()
  );

create policy "organizers and admins can update matches"
  on public.matches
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

create policy "organizers and admins can delete matches"
  on public.matches
  for delete
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer']::public.app_role[])
    or public.is_platform_admin()
  );

create trigger audit_matches_changes
  after insert or update or delete on public.matches
  for each row
  execute function public.audit_row_change();
