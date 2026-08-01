# Milestone 4 — Court Scheduler

Status: **Complete** (scope below)

## Scope decision

Of the court-scheduling features listed in the product brief
(automatic balancing, scheduling, rescheduling, match reassignment,
walkovers, retirements, tournament/court pause/resume, player
substitution), this milestone ships:

- Court management (create/pause/close/remove a court).
- Manual match-to-court assignment and unassignment.
- Automatic assignment (greedy: next ready match in fixture order → next
  free available court).
- Court pause/resume (a `paused` court keeps its current assignment but
  won't accept a new one).
- Walkovers — a match decided without being played, with the same
  winner-propagation-through-the-bracket logic a played result will use.

Deliberately **not** in this milestone:

- **Retirement** (mid-match withdrawal). A retirement is fundamentally a
  live-match-state event — it requires a match to already be "in
  progress" with a score, which doesn't exist until the realtime scoring
  milestone (M5) builds the court state machine (waiting → warmup → live
  → paused → completed) the product spec describes. Modeling retirement
  now would mean guessing at that state machine instead of designing it
  properly when M5 arrives.
- **Player substitution**. This has real implications for an
  already-generated bracket (does the substitute inherit the seed? does
  it require regenerating downstream matches?) that need actual product
  requirements to answer correctly, not an assumption made in passing
  while building court assignment.
- **Automatic rescheduling** beyond auto-assign (e.g., reshuffling
  already-assigned matches to rebalance courts, predicting court
  availability). Auto-assign only fills currently-free courts with
  currently-ready matches — it doesn't move an in-progress assignment.
  Reasonable next step once there's real usage data on what "rebalance"
  should mean.
- **Tournament-wide pause** — that's a `tournaments.status` concern
  (the column already exists) with no UI yet; more naturally bundled
  with the organizer dashboard polish milestone.

## Completed work

- Schema: `courts` table + `matches.court_id`/`assigned_at` (migration
  `0008_courts.sql`) — see `docs/database.md` §4c for the full RLS
  design, including the first real use of the `court_manager` role
  (write access to `courts` and `matches`, but not to fixture
  generation).
- `features/fixtures/match-result.ts` — `applyMatchResult()`, a shared
  helper extracted specifically so walkover (this milestone) and played
  results (M5) go through identical bracket-progression logic rather
  than two implementations that could drift apart.
- Courts feature module (`features/courts/{actions,queries}.ts`):
  `createCourt`, `updateCourtStatus`, `deleteCourt` (refuses if a match
  is currently assigned), `assignMatchToCourt`, `unassignMatch`,
  `autoAssignMatches`, `recordWalkover`.
- UI: a Courts tab on the tournament page — a "waiting for a court"
  queue (with per-match assign-to-court and walkover controls, plus an
  auto-assign button), and a court grid (status control, current match,
  walkover/unassign, remove).
- Access control: the courts page is gated to organizer, `court_manager`,
  or platform admin — the first page in the app where `court_manager`
  is a real, distinct access path rather than a role that exists in the
  schema with nothing that uses it yet.

## Files created (highlights)

- `supabase/migrations/0008_courts.sql`
- `src/features/fixtures/match-result.ts`
- `src/features/courts/{schema,actions,queries}.ts`
- `src/features/courts/components/{add-court-dialog,court-card,ready-matches-queue,walkover-button}.tsx`
- `src/app/(dashboard)/dashboard/tournaments/[slug]/courts/page.tsx`

## Architecture decisions

- **`applyMatchResult()` lives in `features/fixtures/`, not
  `features/courts/`**, even though this milestone's only caller is the
  courts module — because bracket progression is fixture-engine domain
  logic, and M5's scoring module will call the exact same function. This
  keeps "how does a match result affect the bracket" defined in exactly
  one place regardless of how many ways a match can end (walkover today,
  a played score in M5, presumably a retirement later).
- **A court manager can decide a walkover.** RLS widens `matches`
  `UPDATE` to `court_manager` (alongside organizer/admin) specifically
  because walkover and court assignment are both written through
  `matches`. Whether that's the right call once refereeing is a real
  workflow (M5) is an open question, flagged explicitly in
  `docs/database.md` §4c rather than silently assumed correct.
- **Auto-assign is greedy and non-transactional**, same tradeoff as
  fixture regeneration in M3: it loops and assigns one match at a time
  rather than a single atomic operation, because the Supabase JS client
  doesn't expose multi-statement transactions. An error partway through
  leaves some matches assigned and reports exactly how many, rather than
  silently failing or double-assigning a court.
- **No dedicated unit tests this milestone.** Unlike M3's fixture engine
  (a pure, deterministic algorithm with huge test payoff), this
  milestone's logic — assignment, walkover, auto-assign — is inherently
  database-bound: every meaningful invariant ("this court isn't already
  occupied," "this match is actually ready") is a query against live
  state, not a pure function of its inputs. Extracting a fake "pure
  core" purely to have something to unit test would add an abstraction
  with no real payoff. This is a real coverage gap, not a non-issue —
  see Known risks.

## Testing completed

- `npm run typecheck` — pass
- `npm run lint` — pass
- `npm run test` (Vitest) — 75/75 pass (no new tests this milestone —
  see Architecture decisions for why)
- `npm run build` — pass, correct static/dynamic route split including
  the new `/dashboard/tournaments/[slug]/courts` route

## Remaining work / not in this milestone

- Retirement, player substitution, automatic rebalancing, tournament-wide
  pause — see Scope decision above.
- A live/e2e-level test of the assign → walkover → bracket-progression
  path once a real Supabase project is available (see Known risks).

## Known risks

- Same as M1–M3: no live Supabase project connected in this environment.
  This milestone is riskier than the last two on this point specifically
  because it has no unit-test safety net (see Architecture decisions) —
  the assignment/walkover/auto-assign logic has only been verified by
  careful reading, not by running it against real Postgres. Running the
  courts flow end-to-end against a live project (create a court, assign
  a ready match, record a walkover, confirm the bracket advances and the
  court frees) should be the first thing done once one is connected.
- `deleteCourt`'s occupancy check and `assignMatchToCourt`'s
  court-availability check are each a separate read-then-write (not a
  single atomic constraint), so a race between two organizers acting on
  the same tournament at the same instant could in theory both pass the
  check before either write lands. Low real-world likelihood (one
  organizer per tournament, day-of operations aren't usually this
  concurrent) but worth knowing about; a `UNIQUE` constraint on
  `matches.court_id WHERE court_id IS NOT NULL` (partial unique index)
  would close this at the database level cheaply if it ever matters —
  intentionally not added speculatively here.

## Recommended next milestone

**M5 — Realtime Scoring**: the court state machine (waiting → warmup →
live → paused → completed), touch-optimized point scoring, and
retirement handling — consuming the courts and matches this milestone
set up, and finally giving `applyMatchResult()` its second real caller.
