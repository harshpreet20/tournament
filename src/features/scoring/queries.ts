import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/types/database.types"

export type MatchGameRow = Database["public"]["Tables"]["match_games"]["Row"]

export interface MatchScoringContext {
  match: Database["public"]["Tables"]["matches"]["Row"]
  games: MatchGameRow[]
  player1Name: string | null
  player2Name: string | null
  tournamentSlug: string
}

/** Everything the scoring page needs for one match: the match, its games, player names, and the tournament slug (for links/revalidation). */
export async function getMatchScoringContext(matchId: string): Promise<MatchScoringContext | null> {
  const supabase = await createClient()

  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select("*")
    .eq("id", matchId)
    .maybeSingle()

  if (matchError || !match) return null

  const [{ data: games }, { data: tournament }, { data: registrations }] = await Promise.all([
    supabase
      .from("match_games")
      .select("*")
      .eq("match_id", matchId)
      .order("game_number", { ascending: true }),
    supabase.from("tournaments").select("slug").eq("id", match.tournament_id).single(),
    supabase
      .from("tournament_registrations")
      .select("id, full_name")
      .in(
        "id",
        [match.registration_id_1, match.registration_id_2].filter((id): id is string => id !== null)
      ),
  ])

  const nameById = Object.fromEntries((registrations ?? []).map((r) => [r.id, r.full_name]))

  return {
    match,
    games: games ?? [],
    player1Name: match.registration_id_1 ? (nameById[match.registration_id_1] ?? null) : null,
    player2Name: match.registration_id_2 ? (nameById[match.registration_id_2] ?? null) : null,
    tournamentSlug: tournament?.slug ?? "",
  }
}
