"use server"

import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import { createCourtSchema, type CreateCourtInput } from "@/features/courts/schema"
import { applyMatchResult } from "@/features/fixtures/match-result"
import type { Database } from "@/types/database.types"

export interface CourtActionState {
  error: string | null
}

type CourtStatus = Database["public"]["Enums"]["court_status"]

function revalidateCourts(tournamentSlug: string) {
  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/courts`)
}

export async function createCourt(
  tournamentId: string,
  tournamentSlug: string,
  input: CreateCourtInput
): Promise<CourtActionState> {
  const parsed = createCourtSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("courts")
    .insert({ tournament_id: tournamentId, name: parsed.data.name })

  if (error) {
    if (error.code === "23505") {
      return { error: "A court with this name already exists." }
    }
    return { error: "Could not create the court." }
  }

  revalidateCourts(tournamentSlug)
  return { error: null }
}

export async function updateCourtStatus(
  courtId: string,
  tournamentSlug: string,
  status: CourtStatus
): Promise<CourtActionState> {
  const supabase = await createClient()
  const { error } = await supabase.from("courts").update({ status }).eq("id", courtId)

  if (error) {
    return { error: "Could not update the court." }
  }

  revalidateCourts(tournamentSlug)
  return { error: null }
}

export async function deleteCourt(
  courtId: string,
  tournamentSlug: string
): Promise<CourtActionState> {
  const supabase = await createClient()

  const { data: activeMatch } = await supabase
    .from("matches")
    .select("id")
    .eq("court_id", courtId)
    .maybeSingle()

  if (activeMatch) {
    return { error: "Unassign this court's current match before removing it." }
  }

  const { error } = await supabase.from("courts").delete().eq("id", courtId)

  if (error) {
    return { error: "Could not remove the court." }
  }

  revalidateCourts(tournamentSlug)
  return { error: null }
}

export async function assignMatchToCourt(
  matchId: string,
  courtId: string,
  tournamentSlug: string
): Promise<CourtActionState> {
  const supabase = await createClient()

  const [{ data: match, error: matchError }, { data: court, error: courtError }] = await Promise.all([
    supabase.from("matches").select("id, status, court_id").eq("id", matchId).single(),
    supabase.from("courts").select("id, status").eq("id", courtId).single(),
  ])

  if (matchError || !match) return { error: "Match not found." }
  if (courtError || !court) return { error: "Court not found." }

  if (match.status !== "scheduled") {
    return { error: "Only matches with both players known can be assigned to a court." }
  }
  if (match.court_id) {
    return { error: "This match is already assigned to a court." }
  }
  if (court.status !== "available") {
    return { error: "This court isn't available." }
  }

  const { data: occupyingMatch } = await supabase
    .from("matches")
    .select("id")
    .eq("court_id", courtId)
    .maybeSingle()

  if (occupyingMatch) {
    return { error: "This court is already occupied by another match." }
  }

  const { error } = await supabase
    .from("matches")
    .update({ court_id: courtId, assigned_at: new Date().toISOString() })
    .eq("id", matchId)

  if (error) {
    return { error: "Could not assign the match to this court." }
  }

  revalidateCourts(tournamentSlug)
  return { error: null }
}

export async function unassignMatch(
  matchId: string,
  tournamentSlug: string
): Promise<CourtActionState> {
  const supabase = await createClient()
  const { error } = await supabase
    .from("matches")
    .update({ court_id: null, assigned_at: null })
    .eq("id", matchId)

  if (error) {
    return { error: "Could not unassign the match." }
  }

  revalidateCourts(tournamentSlug)
  return { error: null }
}

export interface AutoAssignResult {
  assignedCount: number
  error: string | null
}

/** Greedily assigns the next ready, unassigned matches (fixture order) to available, unoccupied courts. */
export async function autoAssignMatches(
  tournamentId: string,
  tournamentSlug: string
): Promise<AutoAssignResult> {
  const supabase = await createClient()

  const [
    { data: readyMatches, error: matchesError },
    { data: availableCourts, error: courtsError },
    { data: occupiedMatches, error: occupiedError },
  ] = await Promise.all([
    supabase
      .from("matches")
      .select("id")
      .eq("tournament_id", tournamentId)
      .eq("status", "scheduled")
      .is("court_id", null)
      .order("round_number", { ascending: true })
      .order("sequence_in_round", { ascending: true }),
    supabase
      .from("courts")
      .select("id")
      .eq("tournament_id", tournamentId)
      .eq("status", "available"),
    supabase.from("matches").select("court_id").eq("tournament_id", tournamentId).not("court_id", "is", null),
  ])

  if (matchesError || courtsError || occupiedError) {
    return { assignedCount: 0, error: "Could not load matches and courts." }
  }

  const occupiedCourtIds = new Set(occupiedMatches?.map((m) => m.court_id))
  const freeCourts = (availableCourts ?? []).filter((c) => !occupiedCourtIds.has(c.id))
  const assignable = Math.min(readyMatches?.length ?? 0, freeCourts.length)

  if (assignable === 0) {
    return { assignedCount: 0, error: null }
  }

  for (let i = 0; i < assignable; i += 1) {
    const { error } = await supabase
      .from("matches")
      .update({ court_id: freeCourts[i].id, assigned_at: new Date().toISOString() })
      .eq("id", readyMatches![i].id)

    if (error) {
      return { assignedCount: i, error: `Assigned ${i} of ${assignable} before hitting an error.` }
    }
  }

  revalidateCourts(tournamentSlug)
  return { assignedCount: assignable, error: null }
}

export async function recordWalkover(
  matchId: string,
  tournamentSlug: string,
  winnerRegistrationId: string
): Promise<CourtActionState> {
  const supabase = await createClient()

  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select("id, registration_id_1, registration_id_2, status, next_match_id, next_match_slot")
    .eq("id", matchId)
    .single()

  if (matchError || !match) {
    return { error: "Match not found." }
  }

  const result = await applyMatchResult(supabase, match, winnerRegistrationId)
  if (result.error) {
    return { error: result.error }
  }

  revalidateCourts(tournamentSlug)
  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/fixtures`)
  return { error: null }
}
