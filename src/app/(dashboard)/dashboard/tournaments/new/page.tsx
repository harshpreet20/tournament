import type { Metadata } from "next"

import { TournamentForm } from "@/features/tournaments/components/tournament-form"

export const metadata: Metadata = {
  title: "New tournament — ShuttleOS AI",
}

export default function NewTournamentPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create a tournament</h1>
        <p className="text-sm text-muted-foreground">
          You can refine fixtures, courts, and registration after creating it.
        </p>
      </div>
      <div className="max-w-2xl rounded-xl border p-6">
        <TournamentForm />
      </div>
    </div>
  )
}
