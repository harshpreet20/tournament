"use server"

import { revalidatePath } from "next/cache"
import { randomUUID } from "node:crypto"

import { createClient } from "@/lib/supabase/server"
import {
  REGISTRATION_STATUSES,
  registrationRowSchema,
  type ManualRegistrationInput,
} from "@/features/registrations/schema"
import type { Database } from "@/types/database.types"

export interface RegistrationActionState {
  error: string | null
}

type RegistrationSource = Database["public"]["Enums"]["registration_source"]
type RegistrationStatus = Database["public"]["Enums"]["registration_status"]

/** Empty-string form fields mean "not provided" — store as null, not "". */
function orNull(value: string | undefined): string | null {
  return value && value.length > 0 ? value : null
}

function toInsertRow(
  tournamentId: string,
  input: ReturnType<typeof registrationRowSchema.parse>,
  source: RegistrationSource,
  importBatchId: string | null
) {
  return {
    tournament_id: tournamentId,
    full_name: input.fullName,
    email: orNull(input.email),
    phone: orNull(input.phone),
    category: input.category,
    seed: input.seed ?? null,
    notes: orNull(input.notes),
    source,
    import_batch_id: importBatchId,
  }
}

export async function createRegistration(
  tournamentId: string,
  tournamentSlug: string,
  input: ManualRegistrationInput
): Promise<RegistrationActionState> {
  const parsed = registrationRowSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("tournament_registrations")
    .insert(toInsertRow(tournamentId, parsed.data, "manual", null))

  if (error) {
    if (error.code === "23505") {
      return { error: "A player with this email is already registered in this category." }
    }
    return { error: "Could not register the player. Please try again." }
  }

  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/registrations`)
  return { error: null }
}

export interface BulkImportResult {
  inserted: number
  skipped: number
  error: string | null
}

/**
 * Inserts multiple registrations from a parsed CSV/Excel upload in a
 * single import batch. Rows are validated and inserted one at a time so
 * a single bad/duplicate row doesn't abort the whole batch — the caller
 * is expected to have already run findDuplicates() client-side to warn
 * before submission, so a row reaching here that hits the unique
 * constraint is simply skipped and counted.
 */
export async function bulkCreateRegistrations(
  tournamentId: string,
  tournamentSlug: string,
  rows: ManualRegistrationInput[],
  source: Extract<RegistrationSource, "csv_upload" | "excel_upload">
): Promise<BulkImportResult> {
  if (rows.length === 0) {
    return { inserted: 0, skipped: 0, error: "No rows to import." }
  }
  if (rows.length > 1000) {
    return { inserted: 0, skipped: 0, error: "Import is limited to 1000 rows at a time." }
  }

  const supabase = await createClient()
  const importBatchId = randomUUID()

  const validatedRows: ReturnType<typeof registrationRowSchema.parse>[] = []
  for (const row of rows) {
    const parsed = registrationRowSchema.safeParse(row)
    if (parsed.success) {
      validatedRows.push(parsed.data)
    }
  }

  if (validatedRows.length === 0) {
    return { inserted: 0, skipped: rows.length, error: "No valid rows found in the file." }
  }

  const { error, count } = await supabase
    .from("tournament_registrations")
    .insert(
      validatedRows.map((row) => toInsertRow(tournamentId, row, source, importBatchId)),
      { count: "exact" }
    )

  if (error) {
    return {
      inserted: 0,
      skipped: rows.length,
      error: "Import failed — one or more rows conflicted with an existing registration. Remove duplicates flagged in the preview and try again.",
    }
  }

  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/registrations`)
  return { inserted: count ?? validatedRows.length, skipped: rows.length - validatedRows.length, error: null }
}

export async function updateRegistrationStatus(
  registrationId: string,
  tournamentSlug: string,
  status: RegistrationStatus
): Promise<RegistrationActionState> {
  if (!REGISTRATION_STATUSES.includes(status)) {
    return { error: "Invalid status" }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("tournament_registrations")
    .update({ status })
    .eq("id", registrationId)

  if (error) {
    return { error: "Could not update the registration status." }
  }

  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/registrations`)
  return { error: null }
}

export async function removeRegistration(
  registrationId: string,
  tournamentSlug: string
): Promise<RegistrationActionState> {
  const supabase = await createClient()
  const { error } = await supabase
    .from("tournament_registrations")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", registrationId)

  if (error) {
    return { error: "Could not remove the registration." }
  }

  revalidatePath(`/dashboard/tournaments/${tournamentSlug}/registrations`)
  return { error: null }
}
