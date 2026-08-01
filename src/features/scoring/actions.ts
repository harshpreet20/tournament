"use server"

import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import { applyMatchResult } from "@/features/fixtures/match-result"
import type { Database } from "@/types/database.types"

export interface ScoringActionState {
  error: string | null
}

type MatchStatus = Database["public"]["Enums"]["match_status"]

function revalidateMatch(tournamentSlug: string, matchId: string) {
  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/matches/${matchId}/score`)
  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/courts`)
  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/fixtures`)
}

async function transitionStatus(
  matchId: string,
  tournamentSlug: string,
  fromStatuses: MatchStatus[],
  toStatus: MatchStatus
): Promise<ScoringActionState> {
  const supabase = await createClient()

  const { data: match, error: fetchError } = await supabase
    .from("matches")
    .select("status")
    .eq("id", matchId)
    .single()

  if (fetchError || !match) return { error: "Match not found." }
  if (!fromStatuses.includes(match.status)) {
    return { error: `Match must be ${fromStatuses.join(" or ")} for this action.` }
  }

  const { error } = await supabase.from("matches").update({ status: toStatus }).eq("id", matchId)

  if (error) return { error: "Could not update the match." }

  revalidateMatch(tournamentSlug, matchId)
  return { error: null }
}

export async function startWarmup(matchId: string, tournamentSlug: string): Promise<ScoringActionState> {
  return transitionStatus(matchId, tournamentSlug, ["scheduled"], "warmup")
}

export async function startLive(matchId: string, tournamentSlug: string): Promise<ScoringActionState> {
  const supabase = await createClient()

  const { data: match, error: fetchError } = await supabase
    .from("matches")
    .select("status")
    .eq("id", matchId)
    .single()

  if (fetchError || !match) return { error: "Match not found." }
  if (match.status !== "warmup") return { error: "Match must be in warmup to begin play." }

  const { error: gameError } = await supabase
    .from("match_games")
    .insert({ match_id: matchId, game_number: 1 })

  if (gameError) return { error: "Could not start the first game." }

  const { error: statusError } = await supabase
    .from("matches")
    .update({ status: "live" })
    .eq("id", matchId)

  if (statusError) return { error: "Could not start the match." }

  revalidateMatch(tournamentSlug, matchId)
  return { error: null }
}

export async function pauseMatch(matchId: string, tournamentSlug: string): Promise<ScoringActionState> {
  return transitionStatus(matchId, tournamentSlug, ["live"], "paused")
}

export async function resumeMatch(matchId: string, tournamentSlug: string): Promise<ScoringActionState> {
  return transitionStatus(matchId, tournamentSlug, ["paused"], "live")
}

export async function scorePoint(
  matchId: string,
  tournamentSlug: string,
  side: 1 | 2
): Promise<ScoringActionState> {
  const supabase = await createClient()

  const { data, error } = await supabase.rpc("record_point", { p_match_id: matchId, p_side: side })

  if (error || !data || data.length === 0) {
    return { error: "Could not record the point." }
  }

  const result = data[0]

  if (result.match_completed && result.winner_registration_id) {
    const { data: match, error: matchError } = await supabase
      .from("matches")
      .select("id, registration_id_1, registration_id_2, status, next_match_id, next_match_slot")
      .eq("id", matchId)
      .single()

    if (matchError || !match) {
      return { error: "Point recorded, but the match could not be completed." }
    }

    const outcome = await applyMatchResult(supabase, match, result.winner_registration_id, "played")
    if (outcome.error) {
      return { error: outcome.error }
    }
  }

  revalidateMatch(tournamentSlug, matchId)
  return { error: null }
}

export async function undoPoint(matchId: string, tournamentSlug: string): Promise<ScoringActionState> {
  const supabase = await createClient()

  const { error } = await supabase.rpc("undo_last_point", { p_match_id: matchId })

  if (error) {
    return { error: "Nothing to undo, or the match isn't live." }
  }

  revalidateMatch(tournamentSlug, matchId)
  return { error: null }
}

export async function recordRetirement(
  matchId: string,
  tournamentSlug: string,
  winnerRegistrationId: string
): Promise<ScoringActionState> {
  const supabase = await createClient()

  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select("id, registration_id_1, registration_id_2, status, next_match_id, next_match_slot")
    .eq("id", matchId)
    .single()

  if (matchError || !match) {
    return { error: "Match not found." }
  }

  const outcome = await applyMatchResult(supabase, match, winnerRegistrationId, "retirement")
  if (outcome.error) {
    return { error: outcome.error }
  }

  revalidateMatch(tournamentSlug, matchId)
  return { error: null }
}
