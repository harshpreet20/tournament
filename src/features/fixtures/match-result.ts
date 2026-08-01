import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/types/database.types"
import type { MatchRow } from "@/features/fixtures/queries"

export interface ApplyMatchResultOutcome {
  error: string | null
}

type MatchResolution = Database["public"]["Enums"]["match_resolution"]
type MatchStatus = Database["public"]["Enums"]["match_status"]

/** Which match_status values a match may be decided from, per resolution. */
const VALID_SOURCE_STATUSES: Record<Exclude<MatchResolution, "bye">, MatchStatus[]> = {
  // Decided before play started (no-show / pre-match withdrawal).
  walkover: ["scheduled"],
  // Decided mid-play (a live player withdraws) — includes "paused" since
  // a match can be paused (injury timeout, etc.) right before a retirement.
  retirement: ["live", "paused"],
  // Decided by actually completing the match's scoring (record_point()
  // reported match_completed = true).
  played: ["live"],
}

/**
 * Completes a match with a winner and propagates that winner into the
 * next round (single elimination bracket progression), recomputing the
 * next match's status. Also frees the court the match was on, if any.
 *
 * The single place in the codebase that performs bracket progression,
 * regardless of *how* a match ended — walkover (M4), retirement, and a
 * played result (both M5) all go through this function so that logic
 * can't drift into two slightly-different implementations.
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
  winnerRegistrationId: string,
  resolution: Exclude<MatchResolution, "bye"> = "walkover"
): Promise<ApplyMatchResultOutcome> {
  if (!VALID_SOURCE_STATUSES[resolution].includes(match.status)) {
    return { error: "This match isn't in a state where that result can be recorded." }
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
      resolution,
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
