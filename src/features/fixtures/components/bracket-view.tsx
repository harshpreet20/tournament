import { Check } from "lucide-react"

import type { MatchRow } from "@/features/fixtures/queries"
import { cn } from "@/lib/utils"

function PlayerSlot({
  name,
  isWinner,
  isBye,
}: {
  name: string | null
  isWinner: boolean
  isBye: boolean
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 px-3 py-1.5 text-sm",
        isWinner && "font-medium"
      )}
    >
      <span className={cn(!name && "text-muted-foreground italic")}>
        {name ?? (isBye ? "Bye" : "TBD")}
      </span>
      {isWinner ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
    </div>
  )
}

export function BracketView({
  matches,
  nameById,
}: {
  matches: MatchRow[]
  nameById: Record<string, string>
}) {
  const rounds = [...new Set(matches.map((m) => m.round_number))].sort((a, b) => a - b)

  return (
    <div className="flex gap-8 overflow-x-auto pb-4">
      {rounds.map((roundNumber) => {
        const roundMatches = matches
          .filter((m) => m.round_number === roundNumber)
          .sort((a, b) => a.sequence_in_round - b.sequence_in_round)

        return (
          <div key={roundNumber} className="flex min-w-56 flex-col justify-around gap-6">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {roundMatches[0]?.round_name}
            </h3>
            <div className="flex flex-col justify-around gap-6">
              {roundMatches.map((match) => (
                <div key={match.id} className="overflow-hidden rounded-lg border bg-card">
                  <PlayerSlot
                    name={match.registration_id_1 ? (nameById[match.registration_id_1] ?? "Unknown player") : null}
                    isWinner={!!match.winner_registration_id && match.winner_registration_id === match.registration_id_1}
                    isBye={match.is_bye}
                  />
                  <div className="border-t" />
                  <PlayerSlot
                    name={match.registration_id_2 ? (nameById[match.registration_id_2] ?? "Unknown player") : null}
                    isWinner={!!match.winner_registration_id && match.winner_registration_id === match.registration_id_2}
                    isBye={match.is_bye}
                  />
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
