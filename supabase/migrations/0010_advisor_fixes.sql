-- Fixes for findings from the Supabase security/performance advisors
-- run after Milestone 5 migrations landed.
--
-- 1. Pin search_path on set_updated_at (was missing since 0002).
-- 2. Wrap auth.uid()/helper-function calls in `(select ...)` in the RLS
--    policies the advisor flagged, so Postgres evaluates them once per
--    query instead of once per row.
-- 3. Revoke EXECUTE from anon/authenticated on trigger-only functions —
--    they're invoked by the trigger machinery only and were never meant
--    to be callable directly via PostgREST RPC.
-- 4. Add covering indexes for FK columns used in lookups/joins.

alter function public.set_updated_at() set search_path = public, pg_temp;

revoke execute on function public.audit_row_change() from anon, authenticated;
revoke execute on function public.grant_organizer_role() from anon, authenticated;
revoke execute on function public.handle_new_user() from anon, authenticated;

drop policy "users can update their own profile" on public.profiles;
create policy "users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy "users can read their own role grants" on public.user_roles;
create policy "users can read their own role grants"
  on public.user_roles
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy "authenticated users can create their own tournament" on public.tournaments;
create policy "authenticated users can create their own tournament"
  on public.tournaments
  for insert
  to authenticated
  with check (organizer_id = (select auth.uid()));

drop policy "organizers and admins can update their tournament" on public.tournaments;
create policy "organizers and admins can update their tournament"
  on public.tournaments
  for update
  to authenticated
  using (organizer_id = (select auth.uid()) or (select public.is_platform_admin()))
  with check (organizer_id = (select auth.uid()) or (select public.is_platform_admin()));

drop policy "tournaments are visible per visibility and role" on public.tournaments;
create policy "tournaments are visible per visibility and role"
  on public.tournaments
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      visibility = 'public'
      or organizer_id = (select auth.uid())
      or public.has_tournament_role(id, array['organizer', 'referee', 'court_manager']::public.app_role[])
      or (select public.is_platform_admin())
    )
  );

drop policy "tournament staff and the linked player can view registrations" on public.tournament_registrations;
create policy "tournament staff and the linked player can view registrations"
  on public.tournament_registrations
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      public.has_tournament_role(tournament_id, array['organizer', 'referee', 'court_manager']::public.app_role[])
      or (select public.is_platform_admin())
      or linked_profile_id = (select auth.uid())
    )
  );

create index matches_registration_id_1_idx on public.matches (registration_id_1) where registration_id_1 is not null;
create index matches_registration_id_2_idx on public.matches (registration_id_2) where registration_id_2 is not null;
create index matches_winner_registration_id_idx on public.matches (winner_registration_id) where winner_registration_id is not null;
create index tournament_registrations_linked_profile_id_idx on public.tournament_registrations (linked_profile_id) where linked_profile_id is not null;
create index tournament_registrations_partner_registration_id_idx on public.tournament_registrations (partner_registration_id) where partner_registration_id is not null;
