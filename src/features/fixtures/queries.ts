import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/types/database.types"

export type MatchRow = Database["public"]["Tables"]["matches"]["Row"]

/** All generated matches for a category, ordered for display (round, then position). */
export async function listMatches(tournamentId: string, category: string): Promise<MatchRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("matches")
    .select("*")
    .eq("tournament_id", tournamentId)
    .eq("category", category)
    .order("round_number", { ascending: true })
    .order("sequence_in_round", { ascending: true })

  if (error) {
    throw new Error(`Failed to load matches: ${error.message}`)
  }

  return data
}

/** Distinct categories with at least one confirmed registration — the set a fixture can be generated for. */
export async function listConfirmedCategories(tournamentId: string): Promise<string[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tournament_registrations")
    .select("category")
    .eq("tournament_id", tournamentId)
    .eq("status", "confirmed")
    .is("deleted_at", null)

  if (error) {
    throw new Error(`Failed to load categories: ${error.message}`)
  }

  return [...new Set(data.map((row) => row.category))].sort((a, b) => a.localeCompare(b))
}
