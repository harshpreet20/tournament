import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { CalendarDays, MapPin } from "lucide-react"

import { getTournamentBySlug } from "@/features/tournaments/queries"
import { TOURNAMENT_FORMAT_LABELS } from "@/features/tournaments/schema"
import { Badge } from "@/components/ui/badge"

interface TournamentPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({
  params,
}: TournamentPageProps): Promise<Metadata> {
  const { slug } = await params
  const tournament = await getTournamentBySlug(slug)
  return { title: tournament ? `${tournament.name} — ShuttleOS AI` : "Tournament not found" }
}

export default async function TournamentPage({ params }: TournamentPageProps) {
  const { slug } = await params
  const tournament = await getTournamentBySlug(slug)

  if (!tournament) {
    notFound()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{tournament.name}</h1>
          <p className="text-sm text-muted-foreground">
            {TOURNAMENT_FORMAT_LABELS[tournament.format]}
          </p>
        </div>
        <Badge className="capitalize">{tournament.status.replace("_", " ")}</Badge>
      </div>

      <div className="flex flex-wrap gap-6 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <CalendarDays className="size-4" />
          {tournament.start_date} – {tournament.end_date}
        </span>
        {tournament.venue ? (
          <span className="flex items-center gap-1.5">
            <MapPin className="size-4" />
            {tournament.venue}
          </span>
        ) : null}
      </div>

      {tournament.description ? (
        <p className="max-w-2xl whitespace-pre-line text-sm">{tournament.description}</p>
      ) : null}

      <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        Registration, fixtures, and court scheduling arrive in a later milestone.
      </div>
    </div>
  )
}
