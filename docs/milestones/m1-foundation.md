# Milestone 1 — Foundation

Status: **Complete**

## Completed work

- Architecture and database design documented (`docs/architecture.md`,
  `docs/database.md`, `docs/roadmap.md`).
- Project scaffolded: Next.js 16 (App Router, TypeScript strict), Tailwind
  CSS v4, shadcn/ui, Zustand, React Hook Form + Zod, Vitest, Playwright.
- Supabase client setup: browser client, server client (RSC/Server
  Actions), and session-refresh proxy (`src/proxy.ts`, Next 16's renamed
  middleware convention).
- Database schema (5 migrations): `profiles`, `app_role` +
  `user_roles`, `tournaments` (+ enums), `audit_log`. RLS enabled on
  every table from creation. Helper functions
  `is_platform_admin()` / `has_tournament_role()`. Soft delete on
  `tournaments` via `deleted_at`. Auto-provisioning triggers
  (`handle_new_user`, `grant_organizer_role`) so profile and role rows
  are created atomically, never client-writable.
- Auth flow: sign up, sign in, sign out via Supabase Auth, with
  Zod-validated Server Actions and RHF-driven forms.
- Tournament creation vertical slice: organizer dashboard (list +
  empty state), create-tournament form (name, format, visibility,
  venue, description, dates), tournament detail page, public landing
  page listing public tournaments for guests.
- Tests: 22 Vitest unit tests (Zod schemas for auth + tournaments,
  slug generation, a component test for client-side validation) and one
  Playwright e2e spec covering sign-up → create tournament → see it
  listed (self-skips without a live Supabase project; verified the
  harness itself boots and skips correctly).
- Build, lint, and typecheck all pass with zero errors/warnings.

## Files created (highlights)

- `docs/architecture.md`, `docs/database.md`, `docs/roadmap.md`
- `supabase/migrations/0001_extensions.sql` … `0005_audit_log.sql`
- `src/lib/supabase/{client,server,middleware}.ts`, `src/proxy.ts`
- `src/types/database.types.ts` (hand-authored mirror of the schema)
- `src/lib/next-control-flow.ts`
- `src/features/auth/{schema,actions}.ts`,
  `src/features/auth/components/{sign-in-form,sign-up-form}.tsx`
- `src/features/tournaments/{schema,actions,queries,utils}.ts`,
  `src/features/tournaments/components/{tournament-form,tournament-card}.tsx`
- `src/app/(auth)/{sign-in,sign-up}/page.tsx`,
  `src/app/(dashboard)/dashboard/**`, `src/app/page.tsx`
- `tests/unit/*.test.{ts,tsx}`, `tests/e2e/tournament-creation.spec.ts`
- `vitest.config.mts`, `playwright.config.ts`

## Architecture decisions

- Feature-based module structure (`src/features/<name>/`) so future
  milestones (fixtures, scoring, broadcast, ratings) add modules without
  route files becoming god-files.
- `user_roles` has no client-writable INSERT/UPDATE policy — grants only
  happen via `SECURITY DEFINER` triggers, closing the obvious
  privilege-escalation path.
- Public/guest-facing pages (landing page) degrade to an empty state on
  a data-layer error rather than a hard 500; authenticated pages
  intentionally do not, since an organizer needs to see failures. Added
  `isNextControlFlowError()` so that pattern never accidentally swallows
  Next's internal redirect/notFound/dynamic-rendering signals — this was
  caught during build verification (see Known risks).
- No ORM — Supabase-generated types + typed query builders, since an ORM
  would fight the RLS-first design.
- `database.types.ts` is hand-authored for now (no live Supabase project
  in this environment to run codegen against); it must be regenerated
  from the real project the moment one exists, and any future migration
  must update it in the same commit until then.

## Testing completed

- `npm run typecheck` — pass
- `npm run lint` — pass
- `npm run test` (Vitest) — 22/22 pass
- `npm run build` — pass, correct static/dynamic route split
- Playwright harness verified to boot and correctly skip its one spec
  without Supabase credentials; full e2e run needs a real project (see
  Remaining work).

## Remaining work / not in this milestone

Everything in `docs/roadmap.md` M2 onward: registration, fixture engine,
court scheduler, realtime scoring, rally capture, broadcast mode,
spectator mode, rating engine, AI features, statistics, notifications,
offline sync, PWA hardening.

Within the foundation itself, deliberately deferred:
- OAuth providers (email/password only for now).
- Password reset flow.
- Platform admin console (the `platform_admin` role and RLS support
  exist; no UI yet — first consumer will likely be the moderation/
  community-management milestone).
- Tournament edit/soft-delete UI (the RLS policy and column support it;
  no form yet — reasonable to bundle with the fixture engine milestone
  when "editable tournament settings" becomes a real workflow).

## Known risks

- **No live Supabase project is connected in this environment.** The
  schema, RLS policies, and triggers are carefully designed and
  internally consistent, but have not been executed against a real
  Postgres instance. Before relying on this in production: apply the
  migrations to a real project, run `supabase gen types typescript
  --linked` to replace the hand-authored types file, and run the
  Playwright e2e spec against it.
- The public landing page links tournament cards to
  `/dashboard/tournaments/[slug]`, which is behind the authenticated
  dashboard layout — a guest clicking a public tournament today gets
  redirected to sign-in rather than seeing tournament details. This is
  intentional for Milestone 1 (a real guest-facing tournament detail
  page is Spectator Mode, M8) but is worth flagging so it isn't mistaken
  for a bug.
- `npm audit` reports high-severity advisories, all transitive: ESLint's
  dependency chain (`minimatch`/`brace-expansion`, dev-only, not shipped)
  and an advisory against `next`'s bundled `postcss`/`sharp` whose only
  `npm audit fix --force` resolution is downgrading to `next@9.3.3` — a
  clear false-positive range match against a five-year-old major, not a
  real fix. Re-run `npm audit` periodically as upstream packages patch
  these; nothing here is in a code path this milestone added.

## Recommended next milestone

**M2 — Registration**: player registration (manual + Excel/CSV upload),
duplicate detection, and the `tournament_registrations` schema. This is
the natural next dependency for the fixture engine (M3), since fixtures
need a registered player pool to generate against.
