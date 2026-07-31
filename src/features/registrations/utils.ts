import type { RegistrationRowInput } from "@/features/registrations/schema"

export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null
  return email.trim().toLowerCase()
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ")
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, "")
  return digits.length > 0 ? digits : null
}

/** Standard edit-distance metric, used to flag near-duplicate names (typos, OCR-style variants). */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0
  const rows = a.length + 1
  const cols = b.length + 1
  const distances: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0))

  for (let i = 0; i < rows; i += 1) distances[i][0] = i
  for (let j = 0; j < cols; j += 1) distances[0][j] = j

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      distances[i][j] = Math.min(
        distances[i - 1][j] + 1,
        distances[i][j - 1] + 1,
        distances[i - 1][j - 1] + cost
      )
    }
  }

  return distances[rows - 1][cols - 1]
}

export type DuplicateReason = "email" | "phone" | "similar_name"

export interface ExistingRegistrationForDuplicateCheck {
  id: string
  fullName: string
  email: string | null
  phone: string | null
  category: string
}

export interface DuplicateMatch {
  existingId: string
  existingName: string
  reasons: DuplicateReason[]
}

const SIMILAR_NAME_MAX_DISTANCE = 2

/**
 * Flags likely duplicates for a candidate row against the tournament's
 * existing roster (same category — a player can legitimately register
 * for multiple categories). This is a soft warning surfaced to the
 * organizer before insert, not a hard rejection: the database's unique
 * index on (tournament_id, email) is the only hard guard, since name/phone
 * matching has false positives (twins, shared family phone numbers).
 */
export function findDuplicates(
  candidate: Pick<RegistrationRowInput, "fullName" | "email" | "phone" | "category">,
  existing: ExistingRegistrationForDuplicateCheck[]
): DuplicateMatch[] {
  const candidateEmail = normalizeEmail(candidate.email)
  const candidatePhone = normalizePhone(candidate.phone)
  const candidateName = normalizeName(candidate.fullName)

  const matches: DuplicateMatch[] = []

  for (const row of existing) {
    if (row.category !== candidate.category) continue

    const reasons: DuplicateReason[] = []

    if (candidateEmail && normalizeEmail(row.email) === candidateEmail) {
      reasons.push("email")
    }
    if (candidatePhone && normalizePhone(row.phone) === candidatePhone) {
      reasons.push("phone")
    }
    if (
      !reasons.includes("email") &&
      levenshteinDistance(candidateName, normalizeName(row.fullName)) <= SIMILAR_NAME_MAX_DISTANCE
    ) {
      reasons.push("similar_name")
    }

    if (reasons.length > 0) {
      matches.push({ existingId: row.id, existingName: row.fullName, reasons })
    }
  }

  return matches
}
