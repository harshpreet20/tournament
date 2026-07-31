import Link from "next/link"
import { Trophy } from "lucide-react"

import { listPublicTournaments } from "@/features/tournaments/queries"
import { TournamentCard } from "@/features/tournaments/components/tournament-card"
import { Button } from "@/components/ui/button"
import { isNextControlFlowError } from "@/lib/next-control-flow"

export default async function HomePage() {
  // The landing page is public and must stay up for guests even if the
  // data layer is briefly unreachable or misconfigured — degrade to an
  // empty state rather than a hard 500, and log server-side for
  // observability. Authenticated routes (dashboard) intentionally do NOT
  // do this — an error there should surface loudly to the organizer.
  let tournaments: Awaited<ReturnType<typeof listPublicTournaments>> = []
  try {
    tournaments = await listPublicTournaments()
  } catch (error) {
    if (isNextControlFlowError(error)) throw error
    console.error("Failed to load public tournaments for landing page:", error)
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <Trophy className="size-5 text-primary" />
          ShuttleOS <span className="text-primary">AI</span>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/sign-up">Get started</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6">
        <div className="mb-10 space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            The AI tournament operating system for badminton.
          </h1>
          <p className="max-w-xl text-muted-foreground">
            Registration, fixtures, court scheduling, realtime scoring, broadcast,
            and player ratings — in one fast, mobile-first platform.
          </p>
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-medium">Live &amp; upcoming public tournaments</h2>
          {tournaments.length === 0 ? (
            <p className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              No public tournaments yet.{" "}
              <Link href="/sign-up" className="underline underline-offset-4">
                Create the first one
              </Link>
              .
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tournaments.map((tournament) => (
                <TournamentCard key={tournament.id} tournament={tournament} />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
