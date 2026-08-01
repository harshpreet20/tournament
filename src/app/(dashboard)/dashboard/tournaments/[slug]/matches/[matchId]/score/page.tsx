import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { ArrowLeft } from "lucide-react"

import { createClient } from "@/lib/supabase/server"
import { getTournamentBySlug } from "@/features/tournaments/queries"
import { currentUserHasTournamentRole, isCurrentUserPlatformAdmin } from "@/features/auth/queries"
import { getMatchScoringContext } from "@/features/scoring/queries"
import { Scoreboard } from "@/features/scoring/components/scoreboard"

interface ScorePageProps {
  params: Promise<{ slug: string; matchId: string }>
}

export async function generateMetadata({ params }: ScorePageProps): Promise<Metadata> {
  const { slug } = await params
  const tournament = await getTournamentBySlug(slug)
  return { title: tournament ? `Scoring — ${tournament.name}` : "Tournament not found" }
}

export default async function ScorePage({ params }: ScorePageProps) {
  const { slug, matchId } = await params
  const tournament = await getTournamentBySlug(slug)

  if (!tournament) {
    notFound()
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/sign-in")
  }

  const isOrganizer = tournament.organizer_id === user.id
  const canScore =
    isOrganizer ||
    (await currentUserHasTournamentRole(tournament.id, ["referee"])) ||
    (await isCurrentUserPlatformAdmin())

  if (!canScore) {
    return (
      <div className="space-y-4">
        <BackLink slug={slug} />
        <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          Only the tournament organizer or a referee can score this match.
        </div>
      </div>
    )
  }

  const context = await getMatchScoringContext(matchId)

  if (!context || context.match.tournament_id !== tournament.id) {
    notFound()
  }

  return (
    <div className="space-y-6">
      <BackLink slug={slug} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{context.match.round_name}</h1>
        <p className="text-sm text-muted-foreground">
          {tournament.name} · {context.match.category}
        </p>
      </div>
      <Scoreboard
        matchId={matchId}
        tournamentSlug={slug}
        initialMatch={context.match}
        initialGames={context.games}
        player1Name={context.player1Name}
        player2Name={context.player2Name}
      />
    </div>
  )
}

function BackLink({ slug }: { slug: string }) {
  return (
    <Link
      href={`/dashboard/tournaments/${slug}/courts`}
      className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" />
      Back to courts
    </Link>
  )
}
