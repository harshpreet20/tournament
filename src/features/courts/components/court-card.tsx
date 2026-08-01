"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { Trash2 } from "lucide-react"

import { deleteCourt, unassignMatch, updateCourtStatus } from "@/features/courts/actions"
import type { CourtRow } from "@/features/courts/queries"
import { COURT_STATUSES, COURT_STATUS_LABELS } from "@/features/courts/schema"
import type { MatchRow } from "@/features/fixtures/queries"
import { WalkoverButton } from "@/features/courts/components/walkover-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import type { Database } from "@/types/database.types"

type CourtStatus = Database["public"]["Enums"]["court_status"]

export function CourtCard({
  court,
  tournamentSlug,
  currentMatch,
  nameById,
}: {
  court: CourtRow
  tournamentSlug: string
  currentMatch: MatchRow | null
  nameById: Record<string, string>
}) {
  const [isPending, startTransition] = useTransition()

  function handleStatusChange(status: CourtStatus) {
    startTransition(async () => {
      const result = await updateCourtStatus(court.id, tournamentSlug, status)
      if (result.error) toast.error(result.error)
    })
  }

  function handleUnassign() {
    if (!currentMatch) return
    startTransition(async () => {
      const result = await unassignMatch(currentMatch.id, tournamentSlug)
      if (result.error) toast.error(result.error)
    })
  }

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteCourt(court.id, tournamentSlug)
      if (result.error) toast.error(result.error)
    })
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base">{court.name}</CardTitle>
        <div className="flex items-center gap-1.5">
          <Select value={court.status} onValueChange={(v) => handleStatusChange(v as CourtStatus)} disabled={isPending}>
            <SelectTrigger size="sm" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COURT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {COURT_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" disabled={isPending} />}>
              <Trash2 className="size-3.5" />
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove {court.name}?</AlertDialogTitle>
                <AlertDialogDescription>This can&apos;t be undone.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete}>Remove</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardHeader>
      <CardContent>
        {currentMatch ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{currentMatch.round_name}</p>
            <p className="text-sm font-medium">
              {currentMatch.registration_id_1 ? nameById[currentMatch.registration_id_1] : "TBD"}
              {" vs "}
              {currentMatch.registration_id_2 ? nameById[currentMatch.registration_id_2] : "TBD"}
            </p>
            <div className="flex gap-2">
              {currentMatch.registration_id_1 && currentMatch.registration_id_2 ? (
                <WalkoverButton
                  matchId={currentMatch.id}
                  tournamentSlug={tournamentSlug}
                  player1={{
                    id: currentMatch.registration_id_1,
                    name: nameById[currentMatch.registration_id_1] ?? "Unknown",
                  }}
                  player2={{
                    id: currentMatch.registration_id_2,
                    name: nameById[currentMatch.registration_id_2] ?? "Unknown",
                  }}
                />
              ) : null}
              <Button variant="ghost" size="sm" onClick={handleUnassign} disabled={isPending}>
                Unassign
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground italic">No match assigned</p>
        )}
      </CardContent>
    </Card>
  )
}
