import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/types/database.types"

export type TournamentRow = Database["public"]["Tables"]["tournaments"]["Row"]

/** Tournaments organized by the current user, most recent first. */
export async function listMyTournaments(): Promise<TournamentRow[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return []

  const { data, error } = await supabase
    .from("tournaments")
    .select("*")
    .eq("organizer_id", user.id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })

  if (error) {
    throw new Error(`Failed to load tournaments: ${error.message}`)
  }

  return data
}

/** Publicly visible tournaments, most recent first. Powers the landing page. */
export async function listPublicTournaments(limit = 12): Promise<TournamentRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tournaments")
    .select("*")
    .eq("visibility", "public")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    throw new Error(`Failed to load public tournaments: ${error.message}`)
  }

  return data
}

export async function getTournamentBySlug(
  slug: string
): Promise<TournamentRow | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tournaments")
    .select("*")
    .eq("slug", slug)
    .is("deleted_at", null)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to load tournament: ${error.message}`)
  }

  return data
}
