# Milestone 5 — Realtime Scoring

Status: **Complete** (scope below)

## Scope decision

Ships the full on-court state machine the product brief describes
(waiting/scheduled → warmup → live → paused → completed), point-by-point
badminton scoring (21, win-by-2, capped at 30, best of 3), undo,
pause/resume, and retirement — with realtime sync via Supabase Realtime
so the scoreboard updates live with no polling, satisfying that explicit
product requirement for the first time in the app.

Deliberately **not** in this milestone:

- **Rally event capture** (shot/error tagging per point) — explicitly
  its own later milestone (M6) per the roadmap. `match_points` (this
  milestone's point log) is built as the exact table M6 extends with an
  optional tag column, not something that needs retrofitting.
- **Broadcast mode**. The product brief is emphatic that broadcast
  "should never mirror the scoring interface" and must be its own
  realtime-subscribed display surface — building it now, bolted onto
  the scoring page, would be the one thing the brief explicitly warns
  against. This milestone's realtime plumbing (Supabase Realtime on
  `matches`/`match_games`) is exactly what a future broadcast page
  would also subscribe to, just rendered completely differently and
  publicly (no auth, no organizer chrome).
- **Cross-game undo** (reopening an already-completed game). See
  `docs/database.md` §4d for why this is a deliberate function-level
  scope line, not an oversight.
- **Offline queueing of points.** The product brief lists offline-first
  as a cross-cutting requirement, but it's also its own dedicated future
  milestone (M13) with real design questions (conflict resolution,
  duplicate-prevention) that a scoring feature shouldn't answer as a
  side effect. Today, scoring requires connectivity — a dropped
  connection mid-match means the referee's next tap waits for the
  network, it doesn't queue and risk a duplicate point on reconnect.

## Completed work

- Schema (migration `0009_match_scoring.sql`, see `docs/database.md`
  §4d for full rationale): extended `match_status` with
  `warmup`/`live`/`paused`; added `matches.resolution`
  (`bye`/`walkover`/`retirement`/`played`); `match_games` (one row per
  game); `match_points` (append-only point log / undo stack); two
  `SECURITY INVOKER` Postgres functions, `record_point()` and
  `undo_last_point()`, that do the score math atomically under row
  locks so a flaky-connection double-tap can't corrupt a score.
- **Pure scoring rules** (`features/scoring/rules.ts`): the exact same
  21/win-by-2/cap-30/best-of-3 logic as the SQL functions, written as
  tested TypeScript so it can be unit tested and reused for client-side
  "game point"/"match point" display hints without a round trip. 17 unit
  tests serve as the executable spec both implementations are checked
  against.
- `applyMatchResult()` (from M4) generalized to accept a `resolution`
  and the valid source statuses for each (`walkover` from `scheduled`,
  `retirement` from `live`/`paused`, `played` from `live`) — walkover
  (M4), retirement, and a played result (both this milestone) now all
  funnel through the one bracket-progression implementation.
- Scoring feature module (`features/scoring/{rules,actions,queries}.ts`):
  `startWarmup`, `startLive` (opens game 1), `pauseMatch`,
  `resumeMatch`, `scorePoint` (calls `record_point()`, then
  `applyMatchResult()` if it reports the match just ended),
  `undoPoint`, `recordRetirement`.
- **Realtime UI**: a dedicated scoring page with big touch-friendly
  point buttons, live game-point/match-point hints, undo, pause/resume,
  a retirement dialog, and a completed-match summary. The scoreboard
  client component subscribes to Supabase Realtime `postgres_changes`
  on `matches` and `match_games` filtered to the one match — no
  `router.refresh()`, no polling; every viewer of the same match
  (referee scoring it, an organizer checking in) sees updates the
  instant they're written.
- Courts UI updated: an assigned match now links straight to
  Start/Score instead of duplicating walkover controls there — the
  scoring page is the one place that owns a match's full lifecycle
  once it's on a court. (The ready-match queue still offers a direct
  walkover for matches not yet assigned to a court — a no-show doesn't
  need a court first.)

## Files created (highlights)

- `supabase/migrations/0009_match_scoring.sql`
- `src/features/scoring/{rules,actions,queries}.ts`
- `src/features/scoring/components/{scoreboard,retirement-dialog}.tsx`
- `src/app/(dashboard)/dashboard/tournaments/[slug]/matches/[matchId]/score/page.tsx`
- `tests/unit/scoring-rules.test.ts`

## Architecture decisions

- **Scoring math lives in Postgres, not the server action.** Two
  concurrent "point for side 1" requests against a plain
  select-then-update in TypeScript is a real race (a flaky connection
  retry could double-count a point, or a game-completion check could
  read a stale score). `record_point()`/`undo_last_point()` do the
  read-modify-write under `SELECT ... FOR UPDATE` row locks inside one
  atomic function call. They're `SECURITY INVOKER`, not `SECURITY
  DEFINER` — they're a concurrency tool, not a privilege escalation:
  the calling user still needs the same RLS-granted write access either
  way.
- **Referee gets real write access for the first time.** Every
  milestone through M4 kept `referee` read-only (per
  `docs/architecture.md`'s original role table, which always described
  referee as having "scoring authority," just with nothing to score
  yet). `match_games`/`match_points` RLS is organizer/referee (not
  `court_manager` — that split was flagged as an open question in M4
  and is now answered, with reasoning, in `docs/database.md` §4d).
- **The pure rules module and the SQL function are hand-kept in sync**,
  not generated from one source. This is a real maintenance cost,
  called out explicitly in `rules.ts`'s own doc comment so it isn't
  discovered the hard way later — any change to the scoring rules must
  touch both files, and the 17 tests are the way to notice if they
  drift.

## Testing completed

- `npm run typecheck` — pass
- `npm run lint` — pass
- `npm run test` (Vitest) — 92/92 pass (75 pre-M5 + 17 new scoring-rules
  tests)
- `npm run build` — pass, correct static/dynamic route split including
  the new `/dashboard/tournaments/[slug]/matches/[matchId]/score` route
- No new Playwright coverage this milestone (same reasoning as M3/M4 —
  needs a live Supabase project; the existing M1 e2e spec still passes)

## Remaining work / not in this milestone

- Rally event capture, broadcast mode, offline queueing — see Scope
  decision above.
- Cross-game undo / an organizer-level score correction tool.
- A live end-to-end test of the full state machine (assign → warmup →
  live → score to completion → bracket advances) once a real Supabase
  project is connected — see Known risks.

## Known risks

- Same as M1–M4: no live Supabase project connected in this
  environment. This milestone carries the most *unverified* surface
  area of any so far — the `record_point()`/`undo_last_point()`
  Postgres functions, the realtime subscription wiring, and the
  `ALTER TYPE ... ADD VALUE` migration ordering have all been written
  carefully and reasoned through, but none have executed against real
  Postgres. Running the full state machine end-to-end (including
  confirming a completed match actually reaches the bracket via
  `applyMatchResult()` and that the realtime channel delivers updates
  to a second browser tab) should be the very first thing done once a
  live project exists — more important than for any earlier milestone,
  given this is the money-path feature or organizers.
- `record_point()`/`undo_last_point()` are `plpgsql`/SQL text stored in
  a migration file — there is no automated test harness in this
  repository that runs them against a real Postgres instance (that
  would require `supabase start`, a local Postgres, or a CI job wired
  to a test project, none of which exist yet). The 17 `rules.ts` tests
  verify the *scoring rules* are correct; they cannot verify the SQL
  functions apply those rules correctly under real concurrency. Adding
  a `pgTAP`- or integration-test harness once local/CI Postgres is
  available is the natural way to close this gap.
- The realtime subscription assumes Supabase Realtime is enabled for
  the `matches` and `match_games` tables (replication publication) on
  the linked project — this is normally on by default for new Supabase
  projects but is a real one-time setup step to verify, not something
  this codebase can enforce from a migration file.

## Recommended next milestone

**M6 — Rally Event Capture**: optional shot/error tagging per point,
extending `match_points` with the taxonomy from the product brief
(smash winner, net kill, unforced error, etc.) — the natural next step
now that points are being recorded at all, and the foundation the
statistics/analytics milestones need.
