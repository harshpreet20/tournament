import "server-only"

import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/types/database.types"

export type RegistrationRow = Database["public"]["Tables"]["tournament_registrations"]["Row"]

/** All non-deleted registrations for a tournament. RLS restricts this to tournament staff/admins/the linked player. */
export async function listRegistrations(tournamentId: string): Promise<RegistrationRow[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tournament_registrations")
    .select("*")
    .eq("tournament_id", tournamentId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })

  if (error) {
    throw new Error(`Failed to load registrations: ${error.message}`)
  }

  return data
}
