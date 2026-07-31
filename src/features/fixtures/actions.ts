"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import {
  generateFixtures,
  isSupportedFixtureFormat,
  orderPlayersForSeeding,
  type GeneratedMatch,
} from "@/features/fixtures/engine"
import type { Database } from "@/types/database.types"

export interface GenerateFixturesResult {
  matchCount: number
  error: string | null
}

const MIN_REGISTRATIONS = 2

export async function generateFixturesForCategory(
  tournamentId: string,
  tournamentSlug: string,
  category: string
): Promise<GenerateFixturesResult> {
  const supabase = await createClient()

  const { data: tournament, error: tournamentError } = await supabase
    .from("tournaments")
    .select("id, format")
    .eq("id", tournamentId)
    .single()

  if (tournamentError || !tournament) {
    return { matchCount: 0, error: "Tournament not found." }
  }

  if (!isSupportedFixtureFormat(tournament.format)) {
    return {
      matchCount: 0,
      error: `Fixture generation for "${tournament.format.replace(/_/g, " ")}" isn't available yet. Single elimination and round robin are supported today.`,
    }
  }

  const { data: registrations, error: registrationsError } = await supabase
    .from("tournament_registrations")
    .select("id, seed, created_at")
    .eq("tournament_id", tournamentId)
    .eq("category", category)
    .eq("status", "confirmed")
    .is("deleted_at", null)

  if (registrationsError) {
    return { matchCount: 0, error: "Could not load registrations for this category." }
  }

  if (registrations.length < MIN_REGISTRATIONS) {
    return {
      matchCount: 0,
      error: `At least ${MIN_REGISTRATIONS} confirmed players are required (found ${registrations.length}).`,
    }
  }

  const { data: existingMatches, error: existingError } = await supabase
    .from("matches")
    .select("id, is_bye, winner_registration_id")
    .eq("tournament_id", tournamentId)
    .eq("category", category)

  if (existingError) {
    return { matchCount: 0, error: "Could not check existing fixtures." }
  }

  const hasRecordedResults = existingMatches.some(
    (m) => !m.is_bye && m.winner_registration_id !== null
  )
  if (hasRecordedResults) {
    return {
      matchCount: 0,
      error: "This category already has recorded results — regenerating would discard them.",
    }
  }

  const seededPlayers = orderPlayersForSeeding(
    registrations.map((r) => ({
      registrationId: r.id,
      seed: r.seed,
      createdAt: r.created_at,
    }))
  )

  let generated: GeneratedMatch[]
  try {
    generated = generateFixtures(tournament.format, seededPlayers)
  } catch {
    return { matchCount: 0, error: "Could not generate fixtures for this player list." }
  }

  const keyToId = new Map(generated.map((m) => [m.key, randomUUID()]))
  const rows: Database["public"]["Tables"]["matches"]["Insert"][] = generated.map((m) => ({
    id: keyToId.get(m.key)!,
    tournament_id: tournamentId,
    category,
    format: tournament.format,
    round_number: m.roundNumber,
    round_name: m.roundName,
    sequence_in_round: m.sequenceInRound,
    registration_id_1: m.registrationId1,
    registration_id_2: m.registrationId2,
    winner_registration_id: m.winnerRegistrationId,
    is_bye: m.isBye,
    next_match_id: m.nextMatchKey ? keyToId.get(m.nextMatchKey)! : null,
    next_match_slot: m.nextMatchSlot,
    status: m.status,
  }))

  if (existingMatches.length > 0) {
    const { error: deleteError } = await supabase
      .from("matches")
      .delete()
      .eq("tournament_id", tournamentId)
      .eq("category", category)

    if (deleteError) {
      return { matchCount: 0, error: "Could not clear the previous fixtures before regenerating." }
    }
  }

  const { error: insertError } = await supabase.from("matches").insert(rows)

  if (insertError) {
    return { matchCount: 0, error: "Could not save the generated fixtures." }
  }

  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/fixtures`)
  return { matchCount: rows.length, error: null }
}
