-- Live scoring: extends the match_status state machine with the
-- on-court states, and adds match_games/match_points plus two
-- SECURITY INVOKER functions for atomic point scoring. See
-- docs/database.md §4d for the full design rationale.

alter type public.match_status add value 'warmup' before 'completed';
alter type public.match_status add value 'live' before 'completed';
alter type public.match_status add value 'paused' before 'completed';

create type public.match_resolution as enum ('bye', 'walkover', 'retirement', 'played');
create type public.game_status as enum ('in_progress', 'completed');

alter table public.matches add column resolution public.match_resolution;

create table public.match_games (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  game_number integer not null check (game_number between 1 and 3),
  side1_score integer not null default 0 check (side1_score >= 0),
  side2_score integer not null default 0 check (side2_score >= 0),
  winner_side smallint check (winner_side in (1, 2)),
  status public.game_status not null default 'in_progress',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint match_games_unique_game_number unique (match_id, game_number)
);

comment on table public.match_games is
  'One row per game within a match (badminton: best of 3 to 21, win-by-2, capped at 30). Mutated only via record_point()/undo_last_point() for concurrency safety — see docs/database.md §4d.';

create index match_games_match_id_idx on public.match_games (match_id);

create trigger set_match_games_updated_at
  before update on public.match_games
  for each row
  execute function public.set_updated_at();

create table public.match_points (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  game_number integer not null,
  scoring_side smallint not null check (scoring_side in (1, 2)),
  side1_score_after integer not null,
  side2_score_after integer not null,
  created_at timestamptz not null default now()
);

comment on table public.match_points is
  'Append-only point-by-point log — the undo stack, and the base rally_events (Milestone 6) extends with an optional shot/error tag.';

create index match_points_match_game_idx on public.match_points (match_id, game_number);

alter table public.match_games enable row level security;
alter table public.match_points enable row level security;

create policy "tournament staff and admins can view games"
  on public.match_games
  for select
  to authenticated
  using (
    public.has_tournament_role(
      (select tournament_id from public.matches where id = match_id),
      array['organizer', 'referee', 'court_manager']::public.app_role[]
    )
    or public.is_platform_admin()
  );

-- Scoring authority: organizer or referee (not court_manager — see
-- docs/database.md §4d for why this splits from the M4 courts/matches policy).
create policy "organizers and referees can write games"
  on public.match_games
  for insert
  to authenticated
  with check (
    public.has_tournament_role(
      (select tournament_id from public.matches where id = match_id),
      array['organizer', 'referee']::public.app_role[]
    )
    or public.is_platform_admin()
  );

create policy "organizers and referees can update games"
  on public.match_games
  for update
  to authenticated
  using (
    public.has_tournament_role(
      (select tournament_id from public.matches where id = match_id),
      array['organizer', 'referee']::public.app_role[]
    )
    or public.is_platform_admin()
  )
  with check (
    public.has_tournament_role(
      (select tournament_id from public.matches where id = match_id),
      array['organizer', 'referee']::public.app_role[]
    )
    or public.is_platform_admin()
  );

create policy "tournament staff and admins can view points"
  on public.match_points
  for select
  to authenticated
  using (
    public.has_tournament_role(
      (select tournament_id from public.matches where id = match_id),
      array['organizer', 'referee', 'court_manager']::public.app_role[]
    )
    or public.is_platform_admin()
  );

create policy "organizers and referees can insert points"
  on public.match_points
  for insert
  to authenticated
  with check (
    public.has_tournament_role(
      (select tournament_id from public.matches where id = match_id),
      array['organizer', 'referee']::public.app_role[]
    )
    or public.is_platform_admin()
  );

create policy "organizers and referees can delete points"
  on public.match_points
  for delete
  to authenticated
  using (
    public.has_tournament_role(
      (select tournament_id from public.matches where id = match_id),
      array['organizer', 'referee']::public.app_role[]
    )
    or public.is_platform_admin()
  );

create trigger audit_match_games_changes
  after insert or update or delete on public.match_games
  for each row
  execute function public.audit_row_change();

-- Widen the matches UPDATE policy once more to include referee — see
-- docs/database.md §4d. INSERT/DELETE (fixture generation) stay
-- organizer/admin only, unchanged since Milestone 3.
drop policy "organizers, court managers, and admins can update matches" on public.matches;

create policy "organizers, referees, court managers, and admins can update matches"
  on public.matches
  for update
  to authenticated
  using (
    public.has_tournament_role(tournament_id, array['organizer', 'referee', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  )
  with check (
    public.has_tournament_role(tournament_id, array['organizer', 'referee', 'court_manager']::public.app_role[])
    or public.is_platform_admin()
  );

-- Atomic point scoring: increments the current in-progress game's
-- score, detects game/match completion (21, win-by-2, cap 30, first to
-- 2 games), and opens the next game if the match continues. Does NOT
-- itself complete the match (set matches.status/winner) — it reports
-- match completion back to the caller, which applies it via the shared
-- applyMatchResult() TS helper (see docs/database.md §4d).
create function public.record_point(p_match_id uuid, p_side smallint)
returns table (
  game_number integer,
  side1_score integer,
  side2_score integer,
  game_completed boolean,
  match_completed boolean,
  winner_registration_id uuid
)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_match public.matches%rowtype;
  v_game public.match_games%rowtype;
  v_game_winner smallint;
  v_games_won_1 integer;
  v_games_won_2 integer;
  v_match_winner uuid;
begin
  if p_side not in (1, 2) then
    raise exception 'invalid side: %', p_side;
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'match not found';
  end if;
  if v_match.status <> 'live' then
    raise exception 'match is not live';
  end if;

  select * into v_game from public.match_games
    where match_id = p_match_id and status = 'in_progress'
    order by game_number desc
    limit 1
    for update;
  if not found then
    raise exception 'no in-progress game for this match';
  end if;

  if p_side = 1 then
    update public.match_games set side1_score = side1_score + 1
      where id = v_game.id returning * into v_game;
  else
    update public.match_games set side2_score = side2_score + 1
      where id = v_game.id returning * into v_game;
  end if;

  insert into public.match_points (match_id, game_number, scoring_side, side1_score_after, side2_score_after)
  values (p_match_id, v_game.game_number, p_side, v_game.side1_score, v_game.side2_score);

  v_game_winner := null;
  if v_game.side1_score >= 21 or v_game.side2_score >= 21 then
    if v_game.side1_score >= 30 then
      v_game_winner := 1;
    elsif v_game.side2_score >= 30 then
      v_game_winner := 2;
    elsif v_game.side1_score - v_game.side2_score >= 2 then
      v_game_winner := 1;
    elsif v_game.side2_score - v_game.side1_score >= 2 then
      v_game_winner := 2;
    end if;
  end if;

  if v_game_winner is null then
    return query select v_game.game_number, v_game.side1_score, v_game.side2_score, false, false, null::uuid;
    return;
  end if;

  update public.match_games
    set status = 'completed', winner_side = v_game_winner, completed_at = now()
    where id = v_game.id;

  select
    count(*) filter (where winner_side = 1),
    count(*) filter (where winner_side = 2)
    into v_games_won_1, v_games_won_2
    from public.match_games
    where match_id = p_match_id and status = 'completed';

  if v_games_won_1 = 2 or v_games_won_2 = 2 then
    v_match_winner := case when v_games_won_1 = 2 then v_match.registration_id_1 else v_match.registration_id_2 end;
    return query select v_game.game_number, v_game.side1_score, v_game.side2_score, true, true, v_match_winner;
    return;
  end if;

  insert into public.match_games (match_id, game_number) values (p_match_id, v_game.game_number + 1);
  return query select v_game.game_number, v_game.side1_score, v_game.side2_score, true, false, null::uuid;
end;
$$;

comment on function public.record_point(uuid, smallint) is
  'Atomically records one point for the given side, handles game/match completion detection and opening the next game. SECURITY INVOKER — respects the caller''s RLS. Never sets matches.status=completed itself; the caller applies that via applyMatchResult() when match_completed is returned true.';

-- Undoes the most recent point within the current in-progress game
-- only (no cross-game undo — see docs/database.md §4d).
create function public.undo_last_point(p_match_id uuid)
returns table (
  game_number integer,
  side1_score integer,
  side2_score integer
)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_match public.matches%rowtype;
  v_game public.match_games%rowtype;
  v_last_point public.match_points%rowtype;
begin
  select * into v_match from public.matches where id = p_match_id for update;
  if not found then
    raise exception 'match not found';
  end if;
  if v_match.status <> 'live' then
    raise exception 'match is not live';
  end if;

  select * into v_game from public.match_games
    where match_id = p_match_id and status = 'in_progress'
    order by game_number desc
    limit 1
    for update;
  if not found then
    raise exception 'no in-progress game for this match';
  end if;

  select * into v_last_point from public.match_points
    where match_id = p_match_id and game_number = v_game.game_number
    order by created_at desc
    limit 1
    for update;
  if not found then
    raise exception 'nothing to undo in the current game';
  end if;

  delete from public.match_points where id = v_last_point.id;

  if v_last_point.scoring_side = 1 then
    update public.match_games set side1_score = greatest(side1_score - 1, 0)
      where id = v_game.id returning * into v_game;
  else
    update public.match_games set side2_score = greatest(side2_score - 1, 0)
      where id = v_game.id returning * into v_game;
  end if;

  return query select v_game.game_number, v_game.side1_score, v_game.side2_score;
end;
$$;

comment on function public.undo_last_point(uuid) is
  'Undoes the most recent point in the current in-progress game only. SECURITY INVOKER — respects the caller''s RLS.';
