"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Wand2 } from "lucide-react"

import { generateFixturesForCategory } from "@/features/fixtures/actions"
import { Button } from "@/components/ui/button"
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

export function GenerateFixturesButton({
  tournamentId,
  tournamentSlug,
  category,
  mode,
}: {
  tournamentId: string
  tournamentSlug: string
  category: string
  mode: "generate" | "regenerate"
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function run() {
    setError(null)
    startTransition(async () => {
      const result = await generateFixturesForCategory(tournamentId, tournamentSlug, category)
      if (result.error) {
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  if (mode === "generate") {
    return (
      <div className="space-y-2">
        <Button onClick={run} disabled={isPending}>
          <Wand2 className="size-4" />
          {isPending ? "Generating…" : "Generate fixtures"}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="outline" size="sm" disabled={isPending} />}>
          <RefreshCw className="size-4" />
          Regenerate
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate fixtures for {category}?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the current bracket with a freshly generated one from the confirmed
              roster. Only possible while no results have been recorded yet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={run}>Regenerate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
