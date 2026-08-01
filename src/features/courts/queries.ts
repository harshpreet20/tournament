import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/types/database.types"
import type { MatchRow } from "@/features/fixtures/queries"

export type CourtRow = Database["public"]["Tables"]["courts"]["Row"]

export async function listCourts(tournamentId: string): Promise<CourtRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("courts")
    .select("*")
    .eq("tournament_id", tournamentId)
    .order("name", { ascending: true })

  if (error) {
    throw new Error(`Failed to load courts: ${error.message}`)
  }

  return data
}

/** Matches across every category that are ready to play (both players known) and not on a court yet. */
export async function listReadyUnassignedMatches(tournamentId: string): Promise<MatchRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("matches")
    .select("*")
    .eq("tournament_id", tournamentId)
    .eq("status", "scheduled")
    .is("court_id", null)
    .order("round_number", { ascending: true })
    .order("sequence_in_round", { ascending: true })

  if (error) {
    throw new Error(`Failed to load ready matches: ${error.message}`)
  }

  return data
}

/** Matches currently assigned to a court (in progress from a scheduling point of view). */
export async function listAssignedMatches(tournamentId: string): Promise<MatchRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("matches")
    .select("*")
    .eq("tournament_id", tournamentId)
    .not("court_id", "is", null)

  if (error) {
    throw new Error(`Failed to load assigned matches: ${error.message}`)
  }

  return data
}
