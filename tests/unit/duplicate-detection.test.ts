import { describe, expect, it } from "vitest"

import {
  findDuplicates,
  levenshteinDistance,
  normalizeEmail,
  normalizeName,
  normalizePhone,
  type ExistingRegistrationForDuplicateCheck,
} from "@/features/registrations/utils"

describe("normalizeEmail", () => {
  it("lowercases and trims", () => {
    expect(normalizeEmail("  Jane@Example.com  ")).toBe("jane@example.com")
  })
  it("returns null for empty/undefined", () => {
    expect(normalizeEmail("")).toBeNull()
    expect(normalizeEmail(undefined)).toBeNull()
    expect(normalizeEmail(null)).toBeNull()
  })
})

describe("normalizePhone", () => {
  it("strips formatting characters", () => {
    expect(normalizePhone("+1 (555) 010-0100")).toBe("15550100100")
  })
  it("returns null when nothing but formatting remains", () => {
    expect(normalizePhone("()- ")).toBeNull()
  })
})

describe("levenshteinDistance", () => {
  it("is 0 for identical strings", () => {
    expect(levenshteinDistance("jane player", "jane player")).toBe(0)
  })
  it("counts a single substitution", () => {
    expect(levenshteinDistance("jane", "jone")).toBe(1)
  })
  it("counts insertions", () => {
    expect(levenshteinDistance("jane", "janee")).toBe(1)
  })
})

describe("findDuplicates", () => {
  const existing: ExistingRegistrationForDuplicateCheck[] = [
    {
      id: "1",
      fullName: "Jane Player",
      email: "jane@example.com",
      phone: "555-0100",
      category: "Singles",
    },
    {
      id: "2",
      fullName: "John Doe",
      email: null,
      phone: null,
      category: "Doubles",
    },
  ]

  it("flags an exact email match", () => {
    const matches = findDuplicates(
      { fullName: "Some Other Name", email: "JANE@example.com", phone: "", category: "Singles" },
      existing
    )
    expect(matches).toHaveLength(1)
    expect(matches[0].reasons).toContain("email")
  })

  it("flags an exact phone match", () => {
    const matches = findDuplicates(
      { fullName: "Some Other Name", email: "", phone: "555 0100", category: "Singles" },
      existing
    )
    expect(matches[0].reasons).toContain("phone")
  })

  it("flags a near-identical name (typo)", () => {
    const matches = findDuplicates(
      { fullName: "Jane Playr", email: "", phone: "", category: "Singles" },
      existing
    )
    expect(matches[0].reasons).toContain("similar_name")
  })

  it("does not flag an unrelated player", () => {
    const matches = findDuplicates(
      { fullName: "Totally Different Person", email: "different@example.com", phone: "", category: "Singles" },
      existing
    )
    expect(matches).toHaveLength(0)
  })

  it("does not flag the same player registering for a different category", () => {
    const matches = findDuplicates(
      { fullName: "Jane Player", email: "jane@example.com", phone: "555-0100", category: "Doubles" },
      existing
    )
    expect(matches).toHaveLength(0)
  })

  it("does not flag on an empty candidate email/phone against rows with null contact info", () => {
    const matches = findDuplicates(
      { fullName: "Completely Unrelated", email: "", phone: "", category: "Doubles" },
      existing
    )
    expect(matches).toHaveLength(0)
  })
})
