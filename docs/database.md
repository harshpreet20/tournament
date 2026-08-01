# ShuttleOS AI — Database Design (Milestone 1)

Schema lives in `supabase/migrations/`. This document explains the *why*
behind each table; the SQL is the source of truth for the *what*.

## 1. Conventions

- Every table: `id uuid primary key default gen_random_uuid()`.
- Every table: `created_at timestamptz not null default now()`; mutable
  tables also get `updated_at timestamptz not null default now()` kept
  current by a shared `set_updated_at()` trigger.
- Soft-deletable tables get `deleted_at timestamptz`. Default queries and
  RLS `USING` clauses filter `deleted_at IS NULL`; nothing is ever
  `DELETE`d by the application.
- Enums are Postgres `enum` types, not free-text columns, so invalid
  values are rejected at the schema level.
- Every table has RLS **enabled in the same migration that creates it**.
- Foreign keys use `ON DELETE RESTRICT` by default; `ON DELETE CASCADE`
  only where child rows are meaningless without the parent (e.g.
  `user_roles.tournament_id`).

## 2. Tables (Milestone 1)

### `profiles`

One row per `auth.users` row, created automatically by the
`handle_new_user()` trigger on `auth.users` insert. Holds public-facing
profile data that must not live directly on `auth.users`.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | = `auth.users.id` |
| `full_name` | text | required, 1–120 chars |
| `avatar_url` | text | nullable, Supabase Storage path |
| `phone` | text | nullable |
| `created_at` / `updated_at` | timestamptz | |

RLS: any authenticated user may `SELECT` any profile (profiles are not
sensitive — needed to show organizer/referee names publicly). A user may
`UPDATE` only their own row. `INSERT`/`DELETE` are not exposed to clients
(provisioning is trigger-only).

### `app_role`, `user_roles`

```sql
create type app_role as enum ('platform_admin', 'organizer', 'referee', 'court_manager');
```

`player` and `spectator`/`guest` are **not** stored here — see
`docs/architecture.md` §6 and §4. Only roles that grant elevated
*write* access are modeled as rows.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK → `auth.users` | cascade delete |
| `tournament_id` | uuid FK → `tournaments`, nullable | `NULL` = global role (`platform_admin` only, enforced by check constraint) |
| `role` | `app_role` | |
| `created_at` | timestamptz | |

Constraints:
- `UNIQUE (user_id, tournament_id, role)` — no duplicate grants.
- `CHECK (role <> 'platform_admin' OR tournament_id IS NULL)` — admin is
  always global.
- `CHECK (role = 'platform_admin' OR tournament_id IS NOT NULL)` —
  every other role must be tournament-scoped.

Indexes: `(user_id)`, `(tournament_id, role)`.

RLS: a user may `SELECT` their own role rows. Only `SECURITY DEFINER`
functions (invoked by triggers, e.g. tournament creation) insert rows —
no direct client `INSERT`/`UPDATE`/`DELETE` policy exists, which prevents
privilege escalation via a crafted client request.

### `tournament_format`, `tournament_status`, `tournament_visibility`

```sql
create type tournament_format as enum
  ('single_elimination', 'double_elimination', 'round_robin', 'swiss', 'league', 'group_stage');
create type tournament_status as enum
  ('draft', 'registration_open', 'scheduled', 'live', 'paused', 'completed', 'cancelled');
create type tournament_visibility as enum ('public', 'private', 'unlisted');
```

### `tournaments`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `organizer_id` | uuid FK → `auth.users` | `RESTRICT` — a tournament always has an accountable owner |
| `name` | text | required, 3–120 chars |
| `slug` | text | unique, url-safe, generated from name |
| `format` | `tournament_format` | required |
| `status` | `tournament_status` | default `'draft'` |
| `visibility` | `tournament_visibility` | default `'public'` |
| `venue` | text | nullable |
| `description` | text | nullable |
| `start_date` | date | required |
| `end_date` | date | required, `CHECK (end_date >= start_date)` |
| `created_at` / `updated_at` | timestamptz | |
| `deleted_at` | timestamptz | soft delete |

Indexes: unique `(slug)`, `(organizer_id)`, `(status)`, partial index on
`(visibility, status) WHERE deleted_at IS NULL` for the public listing
query.

RLS:
- `SELECT`: allowed if `deleted_at IS NULL` AND (`visibility = 'public'`
  OR the caller is the organizer OR the caller has any tournament role for
  this tournament OR the caller is `platform_admin`).
- `INSERT`: any authenticated user, with `WITH CHECK (organizer_id =
  auth.uid())` — you can only create a tournament you own.
- `UPDATE`: organizer of the row or `platform_admin`.
- `DELETE`: not exposed — deletion is a soft `UPDATE` of `deleted_at`,
  covered by the `UPDATE` policy.

A trigger `grant_organizer_role()` fires `AFTER INSERT` on `tournaments`
and inserts the corresponding `user_roles` row
(`role = 'organizer'`, `tournament_id = NEW.id`, `user_id =
NEW.organizer_id`) via `SECURITY DEFINER`, so the creator immediately has
the scoped role without a second round trip or a client-writable
`user_roles` policy.

### `audit_log`

Generic append-only audit trail, populated by `audit_row_change()`
attached per-table (attached to `tournaments` in this migration; more
tables opt in as they're added).

| Column | Type | Notes |
|---|---|---|
| `id` | bigint identity PK | |
| `table_name` | text | |
| `row_id` | uuid | |
| `action` | text | `INSERT` / `UPDATE` / `DELETE` |
| `actor_id` | uuid | `auth.uid()` at time of change, nullable for system actions |
| `old_data` | jsonb | nullable |
| `new_data` | jsonb | nullable |
| `created_at` | timestamptz | |

RLS: `SELECT` restricted to `platform_admin`. No client `INSERT` policy —
only the trigger (`SECURITY DEFINER`) writes rows.

Index: `(table_name, row_id)`, `(created_at)`.

## 3. Helper functions (`SECURITY DEFINER`, used by RLS policies)

- `is_platform_admin() returns boolean` — checks `user_roles` for a
  global `platform_admin` row for `auth.uid()`.
- `has_tournament_role(p_tournament_id uuid, p_roles app_role[]) returns
  boolean` — checks `user_roles` for any of the given roles scoped to
  the tournament, for `auth.uid()`.

Both are `STABLE SECURITY DEFINER`, owned by a role with no other
privileges, and have `search_path = public, pg_temp` pinned to avoid
search-path hijacking — this is the standard Supabase-recommended
pattern for RLS helper functions that need to bypass RLS on
`user_roles` themselves (otherwise checking a role would recursively
require the role you're checking for).

## 4. Migration files (Milestone 1)

1. `0001_extensions.sql` — enable `pgcrypto` (for `gen_random_uuid()`).
2. `0002_profiles.sql` — `profiles` table, `handle_new_user()` trigger on
   `auth.users`, RLS.
3. `0003_roles.sql` — `app_role` enum, `user_roles` table, RLS,
   `is_platform_admin()` / `has_tournament_role()` helpers.
4. `0004_tournaments.sql` — tournament enums, `tournaments` table, RLS,
   `grant_organizer_role()` trigger, `set_updated_at()` trigger.
5. `0005_audit_log.sql` — `audit_log` table, `audit_row_change()`
   trigger function, attached to `tournaments`.

Each migration is forward-only and idempotent-safe (`create type if not
exists` guards are not available for enums in Postgres, so migrations are
ordered and never re-run out of order — standard Supabase CLI migration
discipline).

## 4a. `tournament_registrations` (Milestone 2)

The player registry for a tournament. As noted in
`docs/architecture.md` §6, a registered player is **not** required to
have a platform account — most community-tournament players never sign
up. `linked_profile_id` is an optional bridge to a real account, used
later (rating engine, player dashboard) once/if that player claims their
history.

```sql
create type registration_status as enum
  ('pending', 'confirmed', 'waitlisted', 'withdrawn');
create type registration_source as enum
  ('manual', 'csv_upload', 'excel_upload');
```

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `tournament_id` | uuid FK → `tournaments` | `CASCADE` — registrations are meaningless without the tournament |
| `full_name` | text | required, 1–120 chars |
| `email` | citext | nullable — many community players have no email |
| `phone` | text | nullable |
| `category` | text | required, free text for M2 (e.g. "Men's Singles"); becomes a proper category/seeding table when the fixture engine ships |
| `partner_registration_id` | uuid, self-FK, nullable | pairs two rows for a doubles entry; `CHECK (partner_registration_id <> id)` |
| `seed` | integer, nullable | organizer-assigned, used by the fixture engine later |
| `status` | `registration_status` | default `'pending'` |
| `source` | `registration_source` | default `'manual'`, set by whichever entry path created the row |
| `import_batch_id` | uuid, nullable | groups rows created by the same CSV/Excel upload for traceability/rollback |
| `linked_profile_id` | uuid FK → `profiles`, nullable | set once the player claims/links this registration to their account |
| `notes` | text | nullable, organizer-only |
| `created_at` / `updated_at` | timestamptz | |
| `deleted_at` | timestamptz | soft delete (withdrawal keeps history; deletion is for organizer mistakes) |

Constraints: `UNIQUE (tournament_id, lower(email)) WHERE email IS NOT
NULL AND deleted_at IS NULL` — the primary duplicate guard at the
database level. Application-level duplicate *detection* (fuzzy name
matching, phone matching) happens in `features/registrations/utils.ts`
before insert, since it needs to surface soft warnings, not hard reject.

Indexes: `(tournament_id)`, `(tournament_id, status)`,
`(import_batch_id)` (partial, `WHERE import_batch_id IS NOT NULL`).

RLS:
- `SELECT`: organizer/referee/court_manager of the tournament, or
  `platform_admin`, or the row's own `linked_profile_id = auth.uid()`.
- `INSERT`/`UPDATE`: organizer of the tournament, or `platform_admin`.
  (Referees and court managers can see the roster but not edit it —
  registration is an organizer responsibility.)
- `DELETE`: not exposed — withdrawal/removal is a soft `UPDATE`.

Migration: `0006_tournament_registrations.sql`.

## 4b. `matches` (Milestone 3)

Holds generated fixtures for one category within a tournament. Populated
by the pure fixture-generation engine (`features/fixtures/engine.ts`),
never hand-written — see `docs/architecture.md` for why format support
is currently limited to single elimination and round robin.

```sql
create type match_status as enum ('pending', 'scheduled', 'completed');
```

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | generated client-side (`crypto.randomUUID()`) at fixture-generation time so bracket links can be wired in one insert — see below |
| `tournament_id` | uuid FK → `tournaments` | `CASCADE` |
| `category` | text | matches `tournament_registrations.category` |
| `format` | `tournament_format` | copied from the tournament at generation time — if the organizer changes tournament format later, existing matches keep the format they were generated under |
| `round_number` | integer | 1-based; bracket round for single elimination, matchday for round robin |
| `round_name` | text | e.g. "Quarterfinal", "Round 3" — computed by the engine, stored so display doesn't need to recompute |
| `sequence_in_round` | integer | display/bracket ordering within the round |
| `registration_id_1` / `registration_id_2` | uuid FK → `tournament_registrations`, nullable | `NULL` = not yet determined (waiting on a feeder match) |
| `winner_registration_id` | uuid FK → `tournament_registrations`, nullable | set immediately for byes; set by the (future) scoring milestone otherwise |
| `is_bye` | boolean | true if this "match" is an automatic advance (only one real player) |
| `next_match_id` | uuid, self-FK, nullable | single elimination only: the match this winner feeds into |
| `next_match_slot` | smallint, nullable | `1` or `2` — which slot of `next_match_id` the winner fills |
| `status` | `match_status` | `pending` (waiting on a feeder), `scheduled` (both players known), `completed` (bye, walkover, or — once the scoring milestone ships — a played result) |
| `court_id` | uuid FK → `courts`, nullable | Milestone 4: which court this match is currently assigned to, if any |
| `assigned_at` | timestamptz, nullable | Milestone 4: when it was assigned to that court |
| `created_at` / `updated_at` | timestamptz | |

Constraints: `CHECK (next_match_slot IS NULL OR next_match_slot IN (1, 2))`,
`CHECK (registration_id_1 <> registration_id_2 OR registration_id_1 IS NULL)`.

Indexes: `(tournament_id, category)`, `(next_match_id)` (partial, `WHERE
next_match_id IS NOT NULL`).

RLS: same shape as `tournament_registrations` — organizer/admin write,
tournament staff + admin read. No public/spectator read policy yet
(that's the spectator-mode milestone, which will add a narrower
public-safe policy rather than widen this one). Unlike every other
table so far, `matches` has a real `DELETE` policy rather than
soft-delete: matches are regenerable derived data (the engine is the
source of truth for *how* they're computed; the registrations and
results feeding it are what's authoritative), so hard-deleting a
superseded generation on regenerate is correct, not a gap.

Regeneration (re-running fixture generation for a category) deletes and
replaces all of that category's matches in a transaction, guarded by a
check in the server action: if any match already has a
`winner_registration_id` set on a **non-bye** match, generation is
refused — that means real results exist (the scoring milestone will be
the only thing that sets a winner on a non-bye match) and regenerating
would silently discard them.

Migration: `0007_matches.sql`.

## 4c. `courts` (Milestone 4)

Physical courts available at a tournament, plus the assignment link on
`matches` (`court_id`/`assigned_at`, added in this milestone's migration
— see §4b) that connects a ready match to one.

```sql
create type court_status as enum ('available', 'paused', 'closed');
```

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `tournament_id` | uuid FK → `tournaments` | `CASCADE` |
| `name` | text | e.g. "Court 1"; unique per tournament |
| `status` | `court_status` | `available` (can accept an assignment), `paused` (temporarily out of use — maintenance, shuttle change — keeps its current assignment if any), `closed` (out for the rest of the tournament) |
| `created_at` / `updated_at` | timestamptz | |

Constraints: `UNIQUE (tournament_id, name)`.

RLS is split more finely than earlier tables, because this is the first
table where the `court_manager` role's whole purpose — managing courts
day-of — actually matters:
- `SELECT`: tournament staff (organizer/referee/court_manager) + admin.
- `INSERT`/`DELETE`: organizer or admin only — adding/removing a
  physical court is tournament setup, not day-of operation.
- `UPDATE`: organizer, `court_manager`, or admin — pausing/resuming a
  court, and (via the `matches` update below) assigning matches to it,
  is exactly the day-of job a court manager exists to do.

The `matches` `UPDATE` policy from Milestone 3 (organizer/admin only) is
widened in this migration to also allow `court_manager`, since court
assignment and walkover decisions are written through `matches`
(`court_id`, `winner_registration_id`, `status`), not through `courts`
itself. `INSERT`/`DELETE` on `matches` (fixture generation/regeneration)
stay organizer/admin only — a court manager assigns and can walkover
matches, but doesn't generate the bracket.

**Deliberately not split further**: whether a court manager should be
allowed to declare a walkover winner, versus that being referee-only, is
a real workflow question — but not one this milestone can answer
correctly by guessing. The realtime scoring milestone (M5) is where the
referee's actual on-court workflow gets designed, and that's the right
place to revisit this split with real requirements instead of an
invented rule now.

Migration: `0008_courts.sql` (also alters `matches` to add
`court_id`/`assigned_at` and widen its `UPDATE` policy).

## 4d. Live scoring: `match_games`, `match_points` (Milestone 5)

This milestone answers §4c's open question: the court's on-court state
machine (`scheduled` → `warmup` → `live` → `paused` → `completed`) lives
on `matches.status` — extending the `match_status` enum from Milestone 3
rather than adding a parallel column, since a match is never in two of
these states at once and the existing `pending`/`scheduled`/`completed`
values already describe points on the same timeline.

```sql
alter type match_status add value 'warmup' before 'completed';
alter type match_status add value 'live' before 'completed';
alter type match_status add value 'paused' before 'completed';

create type match_resolution as enum ('bye', 'walkover', 'retirement', 'played');
```

`matches` gains a `resolution` column (`match_resolution`, nullable —
only set once `status = 'completed'`) recording *how* a match ended.
This is intentionally separate from the existing `is_bye` boolean rather
than replacing it: `is_bye` is structural (set once, at fixture
generation, by the pure engine — see M3) and never changes; `resolution`
is set once, at completion time, by whichever action ends the match. A
bye's `resolution` is `'bye'` for consistency, but nothing reads
`resolution` to detect byes — `is_bye` remains the source of truth for
that, unchanged since Milestone 3.

### `match_games`

One row per game within a match (badminton: best of 3 games to 21,
win-by-2, capped at 30 — see `features/scoring/rules.ts` for the exact
rules as executable, tested logic).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `match_id` | uuid FK → `matches` | `CASCADE` |
| `game_number` | integer | 1–3 |
| `side1_score` / `side2_score` | integer | ≥ 0, current score |
| `winner_side` | smallint, nullable | `1` or `2` once the game is decided |
| `status` | `game_status` (`in_progress`/`completed`) | |
| `completed_at` | timestamptz, nullable | |
| `created_at` / `updated_at` | timestamptz | |

Constraint: `UNIQUE (match_id, game_number)`.

### `match_points`

Append-only point-by-point log — the undo stack, and the foundation the
rally event capture milestone (M6) extends with an optional shot/error
tag per point rather than retrofitting one later.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `match_id` | uuid FK → `matches` | `CASCADE` |
| `game_number` | integer | which game this point belongs to |
| `scoring_side` | smallint | `1` or `2` — who won the rally |
| `side1_score_after` / `side2_score_after` | integer | score snapshot immediately after this point |
| `created_at` | timestamptz | |

No `UPDATE` policy — points are only ever inserted (scoring) or deleted
(undo), never edited in place.

### Why two `SECURITY INVOKER` Postgres functions instead of app-layer read-modify-write

`record_point(match_id, side)` and `undo_last_point(match_id)` do the
score increment/decrement, game-completion detection, and next-game
creation atomically inside Postgres (`SELECT ... FOR UPDATE` row locks),
rather than as separate `select` + `update` calls from the server
action. Two referees will never score the same match, but the same
referee's device can double-fire a tap under a flaky connection —
without row-level locking, two concurrent "point for side 1" requests
against the same aggregate score are a real race (`21` could become
`22` from a retry, or a game-completion check could read a stale
score). Both functions are `SECURITY INVOKER` (they run with the
*caller's* permissions, not elevated ones) — they're a concurrency-
correctness tool, not an RLS bypass; the caller still needs the same
`matches`/`match_games`/`match_points` write access the RLS policies
below require.

Both functions only touch scoring math and the current game/point rows.
When a point completes the *match* (second game won), the function
returns that fact (plus the winner) to the caller — it does **not**
itself set `matches.status = 'completed'` or touch `next_match_id`. The
calling Server Action then calls the same `applyMatchResult()` used by
walkover (M4) and retirement (this milestone) to do that, so there is
still exactly one place in the codebase that performs bracket
progression, regardless of *how* a match ended.

`undo_last_point()` only undoes within the current in-progress game —
there is no cross-game undo (reopening a completed game). This is a
deliberate scope line, not an oversight: the moment a point completes a
game, `record_point()`'s same transaction may already have both marked
that game `completed` *and* opened the next one (or completed the whole
match), so "undo" after that point is ambiguous in a way a single
function call shouldn't try to resolve. A referee who completes a game
by mistake needs an organizer-level correction tool, which is future
work if it turns out to matter in practice.

### RLS

- `match_games` `SELECT`: tournament staff (organizer/referee/court_manager)
  + admin — matches the existing `matches` read policy.
- `match_games` `INSERT`/`UPDATE`: organizer, referee, or admin —
  **not** `court_manager`. This is the split flagged as an open question
  in §4c, now answered: scoring authority belongs to the referee (and
  the organizer, who can always act in any tournament-staff capacity),
  matching `docs/architecture.md`'s role table (*"Referee: Scoring
  authority on assigned courts/matches"*). A court manager can still
  assign matches to courts and pause/resume the *court* (`courts`
  table, unchanged from M4), but cannot record points or a retirement.
- `match_points` `SELECT`: same as `match_games`. `INSERT`/`DELETE`:
  same as `match_games` — always written through `record_point()` /
  `undo_last_point()`, never directly, but the RLS check still applies
  to the invoking user because the functions are `SECURITY INVOKER`.
- `matches` `UPDATE` is widened one more time (organizer, referee,
  court_manager, or admin) so a referee can transition
  `scheduled → warmup → live ⇄ paused → completed` and record a
  retirement — the same policy shape as M4, just with `referee` added.
  `INSERT`/`DELETE` on `matches` (fixture generation) remain
  organizer/admin only, unchanged.

Migration: `0009_match_scoring.sql`.

## 5. Deferred to later milestones (documented here so schema decisions are traceable)

- `rally_events` — rally event capture milestone (extends `match_points`
  with an optional shot/error tag, per point).
- `ratings`, `rating_history` — rating engine milestone.
- `notifications`, `sync_queue` — notifications + offline milestones.
