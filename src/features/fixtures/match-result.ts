import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/types/database.types"
import type { MatchRow } from "@/features/fixtures/queries"

export interface ApplyMatchResultOutcome {
  error: string | null
}

/**
 * Completes a match with a winner and propagates that winner into the
 * next round (single elimination bracket progression), recomputing the
 * next match's status. Also frees the court the match was on, if any.
 *
 * Shared by the court scheduler's walkover action today; the realtime
 * scoring milestone (M5) will call this same function once a played
 * match's score determines a winner, so bracket progression stays
 * correct and in one place regardless of *how* a match was decided.
 *
 * Not a Server Action itself (it takes a live Supabase client, which
 * isn't a serializable argument) — callers are Server Actions that
 * construct the client and then call this.
 */
export async function applyMatchResult(
  supabase: SupabaseClient<Database>,
  match: Pick<
    MatchRow,
    "id" | "registration_id_1" | "registration_id_2" | "status" | "next_match_id" | "next_match_slot"
  >,
  winnerRegistrationId: string
): Promise<ApplyMatchResultOutcome> {
  if (match.status !== "scheduled") {
    return { error: "This match isn't ready to be decided yet — both players must be known." }
  }
  if (
    winnerRegistrationId !== match.registration_id_1 &&
    winnerRegistrationId !== match.registration_id_2
  ) {
    return { error: "The winner must be one of the two players in this match." }
  }

  const { error: updateError } = await supabase
    .from("matches")
    .update({
      status: "completed",
      winner_registration_id: winnerRegistrationId,
      court_id: null,
      assigned_at: null,
    })
    .eq("id", match.id)

  if (updateError) {
    return { error: "Could not record the result." }
  }

  if (match.next_match_id && match.next_match_slot) {
    const { data: nextMatch, error: nextMatchError } = await supabase
      .from("matches")
      .select("id, registration_id_1, registration_id_2")
      .eq("id", match.next_match_id)
      .single()

    if (nextMatchError || !nextMatch) {
      return { error: "Result recorded, but the next round could not be updated." }
    }

    const otherSlotValue =
      match.next_match_slot === 1 ? nextMatch.registration_id_2 : nextMatch.registration_id_1
    const nextStatus = otherSlotValue ? "scheduled" : "pending"

    const { error: propagateError } =
      match.next_match_slot === 1
        ? await supabase
            .from("matches")
            .update({ registration_id_1: winnerRegistrationId, status: nextStatus })
            .eq("id", nextMatch.id)
        : await supabase
            .from("matches")
            .update({ registration_id_2: winnerRegistrationId, status: nextStatus })
            .eq("id", nextMatch.id)

    if (propagateError) {
      return { error: "Result recorded, but the next round could not be updated." }
    }
  }

  return { error: null }
}
