import type { MatchRow } from "@/features/fixtures/queries"
import { Badge } from "@/components/ui/badge"

export function RoundRobinView({
  matches,
  nameById,
}: {
  matches: MatchRow[]
  nameById: Record<string, string>
}) {
  const rounds = [...new Set(matches.map((m) => m.round_number))].sort((a, b) => a - b)

  return (
    <div className="space-y-6">
      {rounds.map((roundNumber) => {
        const roundMatches = matches
          .filter((m) => m.round_number === roundNumber)
          .sort((a, b) => a.sequence_in_round - b.sequence_in_round)

        return (
          <div key={roundNumber} className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              {roundMatches[0]?.round_name}
              <Badge variant="outline" className="font-normal">
                {roundMatches.length} match{roundMatches.length === 1 ? "" : "es"}
              </Badge>
            </h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {roundMatches.map((match) => (
                <div
                  key={match.id}
                  className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
                >
                  <span>
                    {match.registration_id_1
                      ? (nameById[match.registration_id_1] ?? "Unknown player")
                      : "TBD"}
                  </span>
                  <span className="text-xs text-muted-foreground">vs</span>
                  <span>
                    {match.registration_id_2
                      ? (nameById[match.registration_id_2] ?? "Unknown player")
                      : "TBD"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
