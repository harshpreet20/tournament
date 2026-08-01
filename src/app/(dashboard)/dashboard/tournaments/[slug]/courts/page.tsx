import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { ArrowLeft } from "lucide-react"

import { createClient } from "@/lib/supabase/server"
import { getTournamentBySlug } from "@/features/tournaments/queries"
import { currentUserHasTournamentRole, isCurrentUserPlatformAdmin } from "@/features/auth/queries"
import { listRegistrations } from "@/features/registrations/queries"
import { listAssignedMatches, listCourts, listReadyUnassignedMatches } from "@/features/courts/queries"
import { AddCourtDialog } from "@/features/courts/components/add-court-dialog"
import { CourtCard } from "@/features/courts/components/court-card"
import { ReadyMatchesQueue } from "@/features/courts/components/ready-matches-queue"

interface CourtsPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: CourtsPageProps): Promise<Metadata> {
  const { slug } = await params
  const tournament = await getTournamentBySlug(slug)
  return { title: tournament ? `Courts — ${tournament.name}` : "Tournament not found" }
}

export default async function CourtsPage({ params }: CourtsPageProps) {
  const { slug } = await params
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
  const canManageCourts =
    isOrganizer ||
    (await currentUserHasTournamentRole(tournament.id, ["court_manager"])) ||
    (await isCurrentUserPlatformAdmin())

  if (!canManageCourts) {
    return (
      <div className="space-y-4">
        <BackLink slug={slug} />
        <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          Only the tournament organizer or a court manager can manage courts.
        </div>
      </div>
    )
  }

  const [courts, readyMatches, assignedMatches, registrations] = await Promise.all([
    listCourts(tournament.id),
    listReadyUnassignedMatches(tournament.id),
    listAssignedMatches(tournament.id),
    listRegistrations(tournament.id),
  ])

  const nameById = Object.fromEntries(registrations.map((r) => [r.id, r.full_name]))
  const matchByCourtId = Object.fromEntries(
    assignedMatches.filter((m) => m.court_id).map((m) => [m.court_id as string, m])
  )
  const freeCourts = courts
    .filter((c) => c.status === "available" && !matchByCourtId[c.id])
    .map((c) => ({ id: c.id, name: c.name }))

  return (
    <div className="space-y-6">
      <BackLink slug={slug} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Courts</h1>
          <p className="text-sm text-muted-foreground">{tournament.name}</p>
        </div>
        <AddCourtDialog tournamentId={tournament.id} tournamentSlug={slug} />
      </div>

      <ReadyMatchesQueue
        tournamentId={tournament.id}
        tournamentSlug={slug}
        matches={readyMatches}
        freeCourts={freeCourts}
        nameById={nameById}
      />

      {courts.length === 0 ? (
        <div className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
          No courts yet. Add one to start assigning matches.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courts.map((court) => (
            <CourtCard
              key={court.id}
              court={court}
              tournamentSlug={slug}
              currentMatch={matchByCourtId[court.id] ?? null}
              nameById={nameById}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function BackLink({ slug }: { slug: string }) {
  return (
    <Link
      href={`/dashboard/tournaments/${slug}`}
      className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" />
      Back to tournament
    </Link>
  )
}
