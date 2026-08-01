"use client"

import { useState, useTransition } from "react"
import { FlagTriangleRight } from "lucide-react"

import { recordRetirement } from "@/features/scoring/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"

export function RetirementDialog({
  matchId,
  tournamentSlug,
  player1,
  player2,
}: {
  matchId: string
  tournamentSlug: string
  player1: { id: string; name: string }
  player2: { id: string; name: string }
}) {
  const [open, setOpen] = useState(false)
  const [winnerId, setWinnerId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function submit() {
    if (!winnerId) {
      setError("Select which player retired — the other player wins.")
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await recordRetirement(matchId, tournamentSlug, winnerId)
      if (result.error) {
        setError(result.error)
        return
      }
      setOpen(false)
      setWinnerId("")
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setError(null)
          setWinnerId("")
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <FlagTriangleRight className="size-3.5" />
        Retirement
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a retirement</DialogTitle>
          <DialogDescription>
            One player is unable to continue. Select who is <strong>still able to play</strong> —
            that player wins the match.
          </DialogDescription>
        </DialogHeader>

        <RadioGroup value={winnerId} onValueChange={setWinnerId} className="gap-3">
          {[player1, player2].map((player) => (
            <label
              key={player.id}
              htmlFor={`retire-winner-${player.id}`}
              className="flex items-center gap-2 rounded-md border p-3 text-sm has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem value={player.id} id={`retire-winner-${player.id}`} />
              <Label htmlFor={`retire-winner-${player.id}`} className="cursor-pointer font-normal">
                {player.name} wins
              </Label>
            </label>
          ))}
        </RadioGroup>

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="destructive" onClick={submit} disabled={isPending}>
            {isPending ? "Recording…" : "Record retirement"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
