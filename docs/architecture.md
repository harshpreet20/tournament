# ShuttleOS AI — System Architecture

## 1. Purpose of this document

This document defines the technical architecture for ShuttleOS AI, an AI-powered
badminton tournament operating system. It covers system boundaries, module
decomposition, data flow, and the foundation on which every future milestone is
built. It is the reference every engineering "team" (see root prompt) reviews
against before a feature is considered complete.

This is a living document. Update it whenever a milestone changes an
architectural decision recorded here.

## 2. High-level architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                            Client Tier                                │
│  Next.js App Router (RSC + Client Components), PWA, Tailwind/shadcn   │
│  - Organizer / Referee / Court Manager / Player / Admin dashboards    │
│  - Public Spectator App (lightweight, no auth required)               │
│  - Broadcast App (dedicated realtime-only display surface)            │
└───────────────┬─────────────────────────────────────┬────────────────┘
                │ HTTPS (Server Actions / Route Handlers)│ WSS (Realtime)
┌───────────────▼─────────────────────────────────────▼────────────────┐
│                          Supabase Platform                            │
│  - Postgres (source of truth, RLS-enforced multi-tenant data)         │
│  - Auth (email/password + OAuth-ready, JWT, role claims)              │
│  - Realtime (logical replication → websocket fan-out per table)       │
│  - Storage (player photos, OCR source images, sponsor banners)        │
│  - Edge Functions (AI orchestration, OCR pipeline, heavy compute)     │
│  - Cron (rating recalculation, scheduled AI reports, cleanup jobs)    │
└───────────────┬─────────────────────────────────────┬────────────────┘
                │                                       │
        ┌───────▼────────┐                     ┌────────▼────────┐
        │   OpenAI API    │                     │  Vercel Deploy  │
        │ (fixture opt,   │                     │  (Next.js host, │
        │  OCR extraction,│                     │   edge network) │
        │  reports, NL    │                     │                 │
        │  commands)      │                     │                 │
        └─────────────────┘                     └─────────────────┘
```

### Guiding principles

1. **Postgres is the single source of truth.** All derived state (ratings,
   standings, statistics) is computed from immutable event data, never
   hand-edited.
2. **RLS is the authorization layer**, not an afterthought. Every table that
   holds tenant data has RLS enabled from the migration that creates it —
   there is no "add security later" phase.
3. **Realtime is push-based only.** No polling anywhere in the product,
   including the broadcast and spectator surfaces.
4. **Server Actions / Route Handlers are the only place service-role
   Supabase keys are used.** The browser only ever holds the public
   (anon) key plus the user's JWT.
5. **AI is additive, not load-bearing.** Every AI feature (fixture
   optimization, reports, NL commands) must degrade gracefully to a
   deterministic fallback if OpenAI is unavailable or budget-limited.
6. **Offline-first for scoring.** Court-side scoring must survive a
   connectivity drop; local queue + conflict-safe sync is a first-class
   requirement, not a stretch goal.

## 3. Module boundaries (feature-based architecture)

```
src/
  app/                        Next.js App Router routes (thin — delegate to features/)
    (public)/                 Guest-accessible routes (landing, spectator)
    (auth)/                   Sign in / sign up / password reset
    (dashboard)/              Authenticated app shell, role-aware nav
      admin/
      organizer/
      referee/
      court/
      player/
    broadcast/[tournamentId]/ Dedicated broadcast surface (no shared layout)
    api/                      Route handlers for webhooks / non-server-action needs
  features/                   Feature modules — the real unit of ownership
    auth/
    tournaments/
    fixtures/                 (future milestone)
    scoring/                  (future milestone)
    broadcast/                (future milestone)
    ratings/                  (future milestone)
    ...
    Each feature module owns:
      components/   UI specific to the feature
      actions.ts    Server actions (mutations)
      queries.ts    Data-fetching functions
      schema.ts     Zod schemas (shared client/server validation)
      types.ts      Feature-local TypeScript types
      store.ts      Zustand slice, if the feature needs client state
  components/ui/              shadcn/ui primitives (generated, not hand-rolled)
  components/shared/          Cross-feature composed components
  lib/
    supabase/                 client.ts (browser), server.ts (RSC/server actions), middleware.ts
    utils.ts, cn.ts
  stores/                     Global Zustand stores (session, ui)
  types/                      Generated Supabase types (database.types.ts) + shared types
supabase/
  migrations/                 Numbered SQL migrations (source of truth for schema)
tests/
  unit/                       Vitest
  e2e/                        Playwright
docs/                         Architecture, database, API, and runbook documentation
```

**Rule:** `app/` routes must stay thin — they compose feature components and
call feature actions/queries. Business logic never lives directly in a route
file. This keeps the codebase navigable as modules are added (fixtures,
scoring, broadcast, ratings, AI) without route files becoming god-files.

## 4. Roles & authorization model

Roles are split into **global roles** and **tournament-scoped roles**:

| Role | Scope | Notes |
|---|---|---|
| `platform_admin` | Global | Full platform access. Assigned manually, never via self-service. |
| `organizer` | Per-tournament | Owns a tournament: fixtures, courts, players, settings. |
| `referee` | Per-tournament | Scoring authority on assigned courts/matches. |
| `court_manager` | Per-tournament | Manages court state (open/pause/resume), independent of scoring. |
| `player` | Per-tournament (via registration) | Modeled by `tournament_registrations`, not `user_roles` — a player's identity may exist without a platform account (see §6). |
| `spectator` | Implicit | Any authenticated user with no elevated role, viewing public data. |
| `guest` | Implicit | Unauthenticated. Read-only access to public tournament/spectator data. |

Tournament-scoped roles live in `user_roles` with a nullable `tournament_id`
(`NULL` = global role). A single user can hold different roles on different
tournaments (e.g. organizer of Tournament A, referee in Tournament B).

Authorization is enforced at the database via RLS policies driven by
`SECURITY DEFINER` helper functions (`is_platform_admin()`,
`has_tournament_role(tournament_id, role[])`) — see `docs/database.md` §4.
The application layer never trusts client-supplied role claims for
authorization decisions; it only uses them for UI affordances (hide/show).

## 5. Milestone 1 scope (this delivery)

Foundation slice, chosen to exercise the full stack end-to-end before any
other module is built on top of it:

- Project scaffolding: Next.js (App Router, TS strict), Tailwind, shadcn/ui,
  Zustand, React Hook Form + Zod, Vitest, Playwright.
- Supabase client setup: browser client, server client (RSC + Server
  Actions), middleware-based session refresh.
- Database: `profiles`, `user_roles`, `tournaments`, `audit_log` — normalized,
  indexed, constrained, RLS-enabled, with a trigger-based audit trail and
  soft-delete on `tournaments`.
- Auth: email/password sign up & sign in, session-aware middleware,
  automatic `profiles` row provisioning via trigger.
- First vertical slice: authenticated organizer can create a tournament
  (name, sport is fixed to badminton, format, dates, venue, visibility) and
  see it in a dashboard list. Creating a tournament auto-grants the creator
  the `organizer` role scoped to that tournament.
- Tests: Vitest unit tests for Zod schemas and RLS-adjacent pure logic;
  Playwright e2e smoke test for sign-up → create tournament → see it listed.

Explicitly out of scope for Milestone 1 (future milestones, tracked in
`docs/roadmap.md`): fixture engine, court scheduler, realtime scoring,
broadcast mode, rating engine, OCR, AI features, notifications, offline
sync. Each will follow the same design → schema → API → UI → tests →
review cycle documented in the root project instructions.

## 6. Key architectural decisions

- **Players are not required to be platform users.** A tournament
  registers "player" records (name, contact) that may or may not be linked
  to a `profiles` row. This is essential for community tournaments where
  most players never create an account. Registration/rating features
  (future milestones) key off `tournament_registrations.player_id`, not
  `auth.users`. Milestone 1 only lays the FK groundwork; the table itself
  ships in the registration milestone.
- **Soft delete via `deleted_at`.** Tournaments (and later, matches,
  registrations) are never hard-deleted; RLS policies and queries filter
  `deleted_at IS NULL` by default. This preserves historical data for
  reports and ratings.
- **Audit trail via generic `audit_log` table** populated by a single
  trigger function attached per-table, rather than bespoke history tables
  per entity — keeps the pattern reusable as new tables are added.
- **No ORM.** Supabase's generated TypeScript types
  (`database.types.ts`) plus typed query builders (`supabase-js`) are
  sufficient; an ORM would fight RLS-first design and add an abstraction
  layer with no payoff at this scale.
- **Zod schemas are the single validation source**, imported by both the
  client form (`react-hook-form` + `@hookform/resolvers/zod`) and the
  server action, so validation logic never drifts between tiers.

## 7. Non-functional requirements checklist (tracked per milestone)

- [ ] TypeScript strict mode, zero `any` in new code
- [ ] RLS enabled on every new table, default-deny
- [ ] All mutations validated with Zod on the server (never trust client)
- [ ] Lighthouse mobile performance budget respected (future: CI-gated)
- [ ] Realtime subscriptions unsubscribed on unmount (no leaks)
- [ ] Accessible: semantic HTML, keyboard nav, focus states, contrast AA
- [ ] No secrets in client bundles (verified via `NEXT_PUBLIC_` prefix audit)
