import Link from "next/link"
import { CalendarDays, MapPin } from "lucide-react"

import type { TournamentRow } from "@/features/tournaments/queries"
import { TOURNAMENT_FORMAT_LABELS } from "@/features/tournaments/schema"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const STATUS_VARIANT: Record<TournamentRow["status"], "default" | "secondary" | "outline"> = {
  draft: "outline",
  registration_open: "secondary",
  scheduled: "secondary",
  live: "default",
  paused: "outline",
  completed: "outline",
  cancelled: "outline",
}

function formatDateRange(start: string, end: string): string {
  const startDate = new Date(`${start}T00:00:00`)
  const endDate = new Date(`${end}T00:00:00`)
  const formatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
  if (start === end) return formatter.format(startDate)
  return `${formatter.format(startDate)} – ${formatter.format(endDate)}`
}

export function TournamentCard({ tournament }: { tournament: TournamentRow }) {
  return (
    <Link href={`/dashboard/tournaments/${tournament.slug}`}>
      <Card className="h-full transition-colors hover:border-primary/50">
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-base leading-snug">{tournament.name}</CardTitle>
            <Badge variant={STATUS_VARIANT[tournament.status]} className="shrink-0 capitalize">
              {tournament.status.replace("_", " ")}
            </Badge>
          </div>
          <CardDescription>{TOURNAMENT_FORMAT_LABELS[tournament.format]}</CardDescription>
        </CardHeader>
        <div className="flex flex-col gap-1.5 px-6 pb-6 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5 shrink-0" />
            {formatDateRange(tournament.start_date, tournament.end_date)}
          </span>
          {tournament.venue ? (
            <span className="flex items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" />
              {tournament.venue}
            </span>
          ) : null}
        </div>
      </Card>
    </Link>
  )
}
