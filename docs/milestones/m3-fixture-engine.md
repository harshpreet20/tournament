# Milestone 3 — Fixture Engine

Status: **Complete** (single elimination + round robin; see Scope decision)

## Scope decision: two formats, fully correct, not six formats half-built

`tournaments.format` supports six values (`single_elimination`,
`double_elimination`, `round_robin`, `swiss`, `league`, `group_stage`).
This milestone implements fixture generation for **single elimination**
and **round robin** only. That is a deliberate scope cut, not an
oversight — each of the other four breaks the "generate everything up
front from a fixed player list" model this engine uses, in a different
way:

- **Swiss** requires the *previous* round's results to pair the next
  round (players with matching records play each other). It cannot be
  generated all at once — it needs a per-round "generate next round"
  action that reads match results, which doesn't exist until the
  scoring milestone produces results to read.
- **League** is round robin plus a standings/points table, and the
  interesting part (points, tiebreakers, standings display) also
  depends on results that don't exist yet.
- **Double elimination** needs a second bracket (the loser bracket) with
  its own, more complex progression rules (a player drops from winner's
  bracket into a specific loser's-bracket slot depending on the round
  they lost in), plus a grand final with a possible "if necessary" reset
  match. It's a materially different algorithm from single elimination,
  not a small extension of it.
- **Group stage** is group assignment + round robin *within* each group
  + a knockout stage seeded by group standings — i.e., it composes
  round robin, a standings computation, and single elimination. It's the
  natural "capstone" once the other pieces exist and standings can be
  computed from results.

Organizers creating a tournament with an unsupported format see a clear
"not available yet" message on the fixtures page rather than a broken or
partial bracket. `isSupportedFixtureFormat()` is the single source of
truth for this gate, checked in both the server action and the page.

## Completed work

- Schema: `matches` table (migration `0007_matches.sql`) — see
  `docs/database.md` §4b for the full design, including why `matches`
  is the one table so far with a real `DELETE` policy instead of soft
  delete (it's regenerable derived data, not a source-of-truth record).
- **Pure fixture-generation engine** (`src/features/fixtures/engine.ts`),
  framework- and I/O-free:
  - `standardSeedOrder()` — the standard bracket seeding algorithm
    (proof of correctness — no two byes ever pair together — is in the
    function's doc comment and verified by the "gives byes to the top
    seeds" and permutation tests).
  - `buildSingleEliminationBracket()` — handles any player count,
    cascading byes correctly through as many rounds as needed, and
    wires `next_match_id`/`next_match_slot` bracket progression.
  - `buildRoundRobinSchedule()` — standard circle method, handles odd
    counts via a sit-out bye slot (verified: every player plays every
    other player exactly once, each sits out at most one round).
  - `orderPlayersForSeeding()` — explicit seed ascending, then
    registration order for unseeded players.
- **21 unit tests** for the engine alone, covering: exact bracket
  structure for known sizes (4, 8), the classic byes-go-to-top-seeds
  case, multi-round bye cascading (3 players → a Final with one known
  player and one still-TBD), next-match wiring, round-robin pair
  completeness for even and odd counts, and dispatch by format.
- Fixtures feature module (`src/features/fixtures/{actions,queries}.ts`):
  `generateFixturesForCategory` (organizer-gated, validates ≥2 confirmed
  players, refuses to regenerate over recorded results), `listMatches`,
  `listConfirmedCategories`.
- UI: a Fixtures tab on the tournament page — category selector (for
  tournaments with multiple categories), generate/regenerate controls,
  a horizontal bracket view for single elimination, and a round-by-round
  match list for round robin.
- **Fixed a real bug from Milestone 2** while working in this area:
  `revalidatePath` calls in `features/registrations/actions.ts` were
  keyed by the tournament's UUID, but the actual route is keyed by
  slug (`/dashboard/tournaments/[slug]/registrations`) — so those
  revalidations never matched and mutations could leave the page
  showing stale cached data. Threaded `tournamentSlug` through the
  registrations actions and their callers to fix it, and used the
  correct slug-keyed path from the start in the new fixtures actions.

## Files created (highlights)

- `supabase/migrations/0007_matches.sql`
- `src/features/fixtures/{engine,actions,queries}.ts`
- `src/features/fixtures/components/{generate-fixtures-button,bracket-view,round-robin-view}.tsx`
- `src/app/(dashboard)/dashboard/tournaments/[slug]/fixtures/page.tsx`
- `tests/unit/fixture-engine.test.ts`

## Architecture decisions

- **The engine is pure and untyped to the database.** `engine.ts` knows
  nothing about Supabase, UUIDs, or the `matches` table shape — it
  produces logical `GeneratedMatch[]` with string `key`s, and
  `actions.ts` is the only place that maps keys to real UUIDs
  (`crypto.randomUUID()`) and writes rows. This is what makes the 21
  engine tests possible without any database or mocking — they're pure
  function tests, which is exactly the kind of algorithmic logic where
  thorough unit testing has the highest payoff.
- **Regeneration is destructive by design, guarded by a results check.**
  Re-running fixture generation for a category deletes and replaces all
  of that category's matches. The guard — refuse if any non-bye match
  already has `winner_registration_id` set — is a placeholder for "has
  this category actually been played," which today can only be true via
  direct database manipulation (the scoring milestone doesn't exist
  yet), but the check is real and will matter the moment M5 ships.
- **`format` is stored on each `matches` row**, copied from the
  tournament at generation time, not read live from `tournaments.format`
  at display time — so if an organizer somehow changes a tournament's
  format after fixtures exist (no UI for this yet, but the column is
  editable), existing matches keep rendering under the format they were
  actually generated with instead of silently reinterpreting old bracket
  data under a new format.

## Testing completed

- `npm run typecheck` — pass
- `npm run lint` — pass
- `npm run test` (Vitest) — 75/75 pass (54 pre-M3 + 21 new engine tests)
- `npm run build` — pass, correct static/dynamic route split including
  the new `/dashboard/tournaments/[slug]/fixtures` route
- No Playwright changes this milestone (existing e2e spec still covers
  the M1 happy path; a fixtures e2e spec is reasonable future work once
  a live Supabase project is available to run it against)

## Remaining work / not in this milestone

- Double elimination, Swiss, league, group stage — see Scope decision
  above for why each is deferred and what it depends on.
- Bracket editing (manual seed swap, manual bye assignment) — today
  seeding is fully automatic from `registrations.seed`; organizer
  override is reasonable future work but not required to unblock
  scoring.
- A dedicated e2e test for the generate → view → regenerate flow.

## Known risks

- Same as M1/M2: no live Supabase project connected in this
  environment. The migration and RLS policies follow the same verified
  patterns as the earlier milestones but are unexecuted against real
  Postgres.
- `generateFixturesForCategory` does the delete-then-insert as two
  separate Supabase calls, not a single database transaction (Supabase's
  JS client doesn't expose multi-statement transactions directly). If
  the insert fails after the delete succeeds, a category could be left
  with zero matches rather than its previous bracket. This is an
  acceptable risk today (regeneration is an explicit organizer action
  they can just retry, and insert failures here are expected to be rare
  — schema-shaped data generated by tested pure functions), but is worth
  moving into a Postgres function (`SECURITY DEFINER`, single
  transaction) if it ever causes a real incident.

## Recommended next milestone

**M4 — Court Scheduler**: automatic court balancing and scheduling for
the matches this milestone generates, plus walkover/retirement handling.
This is the natural next dependency for realtime scoring (M5), which
needs matches to already be assigned to courts before a referee can
start one.
