"use client"

import { useState, useTransition } from "react"
import { FlagOff } from "lucide-react"

import { recordWalkover } from "@/features/courts/actions"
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

export function WalkoverButton({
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
  const [winnerId, setWinnerId] = useState<string>("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function submit() {
    if (!winnerId) {
      setError("Select which player advances.")
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await recordWalkover(matchId, tournamentSlug, winnerId)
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
        <FlagOff className="size-3.5" />
        Walkover
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a walkover</DialogTitle>
          <DialogDescription>
            The other player didn&apos;t show up or withdrew before play started. Select who
            advances.
          </DialogDescription>
        </DialogHeader>

        <RadioGroup value={winnerId} onValueChange={setWinnerId} className="gap-3">
          {[player1, player2].map((player) => (
            <label
              key={player.id}
              htmlFor={`winner-${player.id}`}
              className="flex items-center gap-2 rounded-md border p-3 text-sm has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem value={player.id} id={`winner-${player.id}`} />
              <Label htmlFor={`winner-${player.id}`} className="cursor-pointer font-normal">
                {player.name} advances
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
          <Button onClick={submit} disabled={isPending}>
            {isPending ? "Recording…" : "Record walkover"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
