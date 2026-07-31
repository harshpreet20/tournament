import { describe, expect, it } from "vitest"

import { createTournamentSchema } from "@/features/tournaments/schema"

const validInput = {
  name: "City Open Badminton Championship",
  format: "single_elimination" as const,
  visibility: "public" as const,
  venue: "Community Sports Hall",
  description: "Annual community tournament.",
  startDate: "2026-08-01",
  endDate: "2026-08-03",
}

describe("createTournamentSchema", () => {
  it("accepts a fully valid tournament", () => {
    const result = createTournamentSchema.safeParse(validInput)
    expect(result.success).toBe(true)
  })

  it("accepts optional fields being omitted", () => {
    const result = createTournamentSchema.safeParse({
      ...validInput,
      venue: "",
      description: "",
    })
    expect(result.success).toBe(true)
  })

  it("rejects a name shorter than 3 characters", () => {
    const result = createTournamentSchema.safeParse({ ...validInput, name: "AB" })
    expect(result.success).toBe(false)
  })

  it("rejects an invalid format", () => {
    const result = createTournamentSchema.safeParse({
      ...validInput,
      format: "not-a-real-format",
    })
    expect(result.success).toBe(false)
  })

  it("rejects an end date before the start date", () => {
    const result = createTournamentSchema.safeParse({
      ...validInput,
      startDate: "2026-08-10",
      endDate: "2026-08-01",
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toContain("endDate")
    }
  })

  it("accepts a single-day tournament (start === end)", () => {
    const result = createTournamentSchema.safeParse({
      ...validInput,
      startDate: "2026-08-01",
      endDate: "2026-08-01",
    })
    expect(result.success).toBe(true)
  })
})
