import Link from "next/link"
import type { Metadata } from "next"
import { Plus } from "lucide-react"

import { listMyTournaments } from "@/features/tournaments/queries"
import { TournamentCard } from "@/features/tournaments/components/tournament-card"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = {
  title: "Your tournaments — ShuttleOS AI",
}

export default async function DashboardPage() {
  const tournaments = await listMyTournaments()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your tournaments</h1>
          <p className="text-sm text-muted-foreground">
            Tournaments you organize, most recent first.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/tournaments/new">
            <Plus className="size-4" />
            New tournament
          </Link>
        </Button>
      </div>

      {tournaments.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-16 text-center">
          <p className="text-sm text-muted-foreground">
            You haven&apos;t created a tournament yet.
          </p>
          <Button asChild>
            <Link href="/dashboard/tournaments/new">
              <Plus className="size-4" />
              Create your first tournament
            </Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tournaments.map((tournament) => (
            <TournamentCard key={tournament.id} tournament={tournament} />
          ))}
        </div>
      )}
    </div>
  )
}
