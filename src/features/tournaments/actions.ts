"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import { createTournamentSchema, type CreateTournamentInput } from "@/features/tournaments/schema"
import { slugifyWithSuffix } from "@/features/tournaments/utils"

export interface CreateTournamentState {
  error: string | null
}

const MAX_SLUG_ATTEMPTS = 3

export async function createTournament(
  input: CreateTournamentInput
): Promise<CreateTournamentState> {
  const parsed = createTournamentSchema.safeParse(input)

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "You must be signed in to create a tournament." }
  }

  const { name, format, visibility, venue, description, startDate, endDate } =
    parsed.data

  let slugAttempt = 0
  let insertedSlug: string | null = null

  while (slugAttempt < MAX_SLUG_ATTEMPTS && !insertedSlug) {
    slugAttempt += 1
    const slug = slugifyWithSuffix(name)

    const { error } = await supabase.from("tournaments").insert({
      organizer_id: user.id,
      name,
      slug,
      format,
      visibility,
      venue: venue || null,
      description: description || null,
      start_date: startDate,
      end_date: endDate,
    })

    if (!error) {
      insertedSlug = slug
      break
    }

    // Postgres unique_violation — retry with a fresh slug suffix.
    if (error.code !== "23505") {
      return { error: "Could not create tournament. Please try again." }
    }
  }

  if (!insertedSlug) {
    return { error: "Could not create tournament. Please try again." }
  }

  revalidatePath("/dashboard")
  redirect(`/dashboard/tournaments/${insertedSlug}`)
}
