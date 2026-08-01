"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Wand2 } from "lucide-react"

import { assignMatchToCourt, autoAssignMatches } from "@/features/courts/actions"
import { WalkoverButton } from "@/features/courts/components/walkover-button"
import type { MatchRow } from "@/features/fixtures/queries"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

function AssignRow({
  match,
  tournamentSlug,
  freeCourts,
  nameById,
}: {
  match: MatchRow
  tournamentSlug: string
  freeCourts: { id: string; name: string }[]
  nameById: Record<string, string>
}) {
  const [courtId, setCourtId] = useState<string>("")
  const [isPending, startTransition] = useTransition()

  function handleAssign() {
    if (!courtId) return
    startTransition(async () => {
      const result = await assignMatchToCourt(match.id, courtId, tournamentSlug)
      if (result.error) toast.error(result.error)
      else setCourtId("")
    })
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2">
      <div>
        <p className="text-sm font-medium">
          {match.registration_id_1 ? nameById[match.registration_id_1] : "TBD"}
          {" vs "}
          {match.registration_id_2 ? nameById[match.registration_id_2] : "TBD"}
        </p>
        <p className="text-xs text-muted-foreground">{match.round_name}</p>
      </div>
      <div className="flex items-center gap-2">
        {match.registration_id_1 && match.registration_id_2 ? (
          <WalkoverButton
            matchId={match.id}
            tournamentSlug={tournamentSlug}
            player1={{ id: match.registration_id_1, name: nameById[match.registration_id_1] ?? "Unknown" }}
            player2={{ id: match.registration_id_2, name: nameById[match.registration_id_2] ?? "Unknown" }}
          />
        ) : null}
        <Select
          value={courtId}
          onValueChange={(value) => setCourtId(value ?? "")}
          disabled={isPending || freeCourts.length === 0}
        >
          <SelectTrigger size="sm" className="w-36">
            <SelectValue placeholder="Assign to…" />
          </SelectTrigger>
          <SelectContent>
            {freeCourts.map((court) => (
              <SelectItem key={court.id} value={court.id}>
                {court.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={handleAssign} disabled={!courtId || isPending}>
          Assign
        </Button>
      </div>
    </div>
  )
}

export function ReadyMatchesQueue({
  tournamentId,
  tournamentSlug,
  matches,
  freeCourts,
  nameById,
}: {
  tournamentId: string
  tournamentSlug: string
  matches: MatchRow[]
  freeCourts: { id: string; name: string }[]
  nameById: Record<string, string>
}) {
  const [isPending, startTransition] = useTransition()

  function handleAutoAssign() {
    startTransition(async () => {
      const result = await autoAssignMatches(tournamentId, tournamentSlug)
      if (result.error) {
        toast.error(result.error)
      } else if (result.assignedCount === 0) {
        toast.info("No matches could be assigned — check for free courts or ready matches.")
      } else {
        toast.success(`Assigned ${result.assignedCount} match${result.assignedCount === 1 ? "" : "es"}.`)
      }
    })
  }

  if (matches.length === 0) {
    return <p className="text-sm text-muted-foreground">No matches waiting for a court.</p>
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Waiting for a court ({matches.length})</h3>
        <Button variant="outline" size="sm" onClick={handleAutoAssign} disabled={isPending || freeCourts.length === 0}>
          <Wand2 className="size-3.5" />
          Auto-assign
        </Button>
      </div>
      <div className="space-y-2">
        {matches.map((match) => (
          <AssignRow
            key={match.id}
            match={match}
            tournamentSlug={tournamentSlug}
            freeCourts={freeCourts}
            nameById={nameById}
          />
        ))}
      </div>
    </div>
  )
}
