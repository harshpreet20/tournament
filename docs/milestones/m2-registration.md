# Milestone 2 — Registration

Status: **Complete**

## Completed work

- Schema design documented in `docs/database.md` §4a: `tournament_registrations`
  table, `registration_status`/`registration_source` enums, RLS, duplicate
  guard.
- Migration `0006_tournament_registrations.sql`: table, indexes, RLS
  (organizer/admin manage, staff + linked player view), audit trigger,
  `updated_at` trigger. `database.types.ts` updated to match.
- Registrations feature module (`src/features/registrations/`):
  - `schema.ts` — shared Zod schema for both the manual form and
    bulk-import rows (plain, non-preprocessing, so `zodResolver` types
    line up with `useForm<T>`).
  - `csv.ts` — dependency-free RFC 4180 CSV parser, flexible header
    aliasing (Name/Email/Phone/Category/Seed/Notes and common synonyms),
    and a coercion step for bulk rows.
  - `utils.ts` — duplicate detection: exact email/phone match plus
    Levenshtein-distance near-name matching, scoped per category (a
    player can legitimately register for multiple categories).
  - `actions.ts` — `createRegistration`, `bulkCreateRegistrations`
    (batched with an `import_batch_id` for traceability), `updateRegistrationStatus`,
    `removeRegistration` (soft delete).
  - `queries.ts` — `listRegistrations`.
- UI: "Registrations" tab on the tournament detail page —
  manual add dialog, CSV import dialog with a preview table that flags
  duplicates and lets the organizer deselect rows before import, and a
  roster table with inline status changes and remove-with-confirmation.
- Access control: the registrations page is gated to the tournament's
  organizer or a platform admin (checked against `tournament.organizer_id`
  and a new `isCurrentUserPlatformAdmin()` helper), on top of the RLS
  policies that enforce the same thing at the database layer.
- Toasts (`sonner`) wired up globally for action feedback; added a
  `next-themes` `ThemeProvider` since the toaster needs one.
- 32 new Vitest unit tests (schema, CSV parsing, duplicate detection) —
  86 total across the project, all passing. Build/lint/typecheck clean.

## Files created (highlights)

- `supabase/migrations/0006_tournament_registrations.sql`
- `src/features/registrations/{schema,csv,utils,actions,queries}.ts`
- `src/features/registrations/components/{registration-form-dialog,csv-import-dialog,registrations-table}.tsx`
- `src/features/auth/queries.ts` (`isCurrentUserPlatformAdmin`)
- `src/app/(dashboard)/dashboard/tournaments/[slug]/registrations/page.tsx`
- `src/components/theme-provider.tsx`
- `tests/unit/{registration-schema,csv,duplicate-detection}.test.ts`

## Architecture decisions

- **No `xlsx` (SheetJS) dependency.** Every version on npm carries
  unpatched high-severity prototype-pollution and ReDoS advisories, and
  this feature's entire job is parsing untrusted user-uploaded files —
  exactly the exploit vector those advisories describe. Shipped CSV
  import only (which Excel/Sheets/Numbers all export to); `.xlsx` direct
  upload is deferred until a safe parser exists, and `registration_source`
  already has an `excel_upload` value reserved for it.
- **Duplicate detection is a soft warning, not a hard rule**, except for
  exact-email collisions (a real database constraint). Name/phone
  matching has legitimate false positives (twins, a shared family phone),
  so the organizer sees flagged rows in the import preview and decides —
  the system never silently drops or silently merges a row.
- **Registration write access is organizer-only**, not referee/court-manager,
  reflected in both the RLS policy and the page-level guard — two
  independent enforcement layers for the same rule, which is the pattern
  established in Milestone 1 and continued here.
- Reused Milestone 1's schema pattern (`.optional().or(z.literal(""))`,
  no `z.preprocess`/`z.transform` in form-facing schemas) after hitting
  and fixing a real type mismatch between `zodResolver` and `useForm<T>`
  when a schema's input/output types diverge — documented inline in
  `schema.ts` so it isn't reintroduced by a future contributor reaching
  for `z.preprocess` out of habit.
- Discovered mid-milestone that this codebase's shadcn/ui primitives
  (`Dialog`, `AlertDialog`) are built on `@base-ui/react`, not Radix —
  they use a `render={<Button />}` prop instead of Radix's `asChild`.
  `Button` itself was patched in Milestone 1 to a Radix-`Slot`-based
  implementation for `asChild` support (needed for `<Button asChild><Link>`),
  which the shadcn CLI's `add` command reverted twice more this
  milestone when installing unrelated components — reapplied both times
  and confirmed with a full typecheck. Worth remembering for M3+: run
  `shadcn add` for one component at a time and diff `button.tsx`
  afterward, or the fix will need reapplying again.

## Testing completed

- `npm run typecheck` — pass
- `npm run lint` — pass
- `npm run test` (Vitest) — 86/86 pass (54 pre-existing + 32 new)
- `npm run build` — pass, correct static/dynamic route split including
  the new `/dashboard/tournaments/[slug]/registrations` route
- `npm audit` — same 3 pre-existing false-positive advisories as M1
  (transitive `next`/`postcss`/`sharp`), nothing new

## Remaining work / not in this milestone

- Excel (`.xlsx`) direct upload — deferred, see Architecture decisions.
- OCR-based registration extraction from images/screenshots/PDFs — this
  is explicitly an AI-features-milestone item (M10) per the product
  brief, not registration-milestone scope.
- Duplicate **merge** workflow (combining two flagged rows into one) —
  current UI only lets the organizer include/exclude a flagged row, not
  merge it with the existing match. Worth adding once real usage shows
  whether organizers want merge vs. just skip-and-re-enter.
- Partner pairing UI for doubles categories — the `partner_registration_id`
  column exists and is constrained, but no UI sets it yet; natural fit
  for the fixture engine milestone when doubles pairing becomes load-bearing.
- Player-facing "claim your registration" flow to set `linked_profile_id`
  — deferred to the player dashboard milestone.

## Known risks

- Same as M1: no live Supabase project connected in this environment.
  The migration and RLS policies are internally consistent and follow
  the same verified patterns as M1's schema, but are unexecuted against
  real Postgres — apply before production use and regenerate
  `database.types.ts`.
- The CSV bulk-insert (`bulkCreateRegistrations`) inserts all validated
  rows in one Supabase call; if the batch hits the `(tournament_id,
  email)` unique constraint on any row, the **entire batch** is rejected
  (Postgres transaction semantics), not just the offending row — the
  organizer sees a clear error asking them to remove the flagged
  duplicate and retry. This is a deliberate simplicity/safety tradeoff
  for M2 (no partial-batch state to reconcile); if usage shows large
  imports commonly contain one bad row among hundreds, revisit with
  row-by-row upsert or a staging-table pattern.

## Recommended next milestone

**M3 — Fixture Engine**: round robin, knockout, Swiss, league, and group
stage generation against the registered player pool this milestone
built. Natural sequencing: registrations exist and are queryable per
category, which is exactly what a fixture generator needs as input.
