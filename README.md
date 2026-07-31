# ShuttleOS AI

AI Tournament Operating System for Badminton.

See [`docs/architecture.md`](docs/architecture.md) for system design,
[`docs/database.md`](docs/database.md) for schema, and
[`docs/roadmap.md`](docs/roadmap.md) for milestone status.

## Stack

Next.js (App Router, TypeScript) · Tailwind CSS · shadcn/ui · Supabase
(Postgres, Auth, Realtime, Storage, Edge Functions) · Zustand ·
React Hook Form + Zod · Vitest · Playwright · Vercel.

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a Supabase project, then apply the migrations in
   `supabase/migrations/` in order (via the Supabase CLI, `supabase db
   push`, or the SQL editor).

3. Copy `.env.example` to `.env.local` and fill in your project's URL and
   anon key:

   ```bash
   cp .env.example .env.local
   ```

4. Run the dev server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest (unit) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Playwright (e2e) — requires `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` pointed at a project with the migrations applied; specs self-skip otherwise |

## Project structure

See `docs/architecture.md` §3 for the full breakdown. In short:
`src/app/` holds thin route files, `src/features/<name>/` holds each
module's schema/actions/queries/components, `src/components/ui/` holds
shadcn/ui primitives, and `supabase/migrations/` is the schema source of
truth.
