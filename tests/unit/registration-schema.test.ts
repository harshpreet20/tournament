import { describe, expect, it } from "vitest"

import { registrationRowSchema } from "@/features/registrations/schema"

const validRow = {
  fullName: "Jane Player",
  email: "jane@example.com",
  phone: "555-0100",
  category: "Women's Singles",
  seed: 1,
  notes: "Left-handed",
}

describe("registrationRowSchema", () => {
  it("accepts a fully valid row", () => {
    expect(registrationRowSchema.safeParse(validRow).success).toBe(true)
  })

  it("accepts empty-string optional fields (form default state)", () => {
    const result = registrationRowSchema.safeParse({
      ...validRow,
      email: "",
      phone: "",
      notes: "",
      seed: undefined,
    })
    expect(result.success).toBe(true)
  })

  it("rejects a missing name", () => {
    expect(registrationRowSchema.safeParse({ ...validRow, fullName: "" }).success).toBe(false)
  })

  it("rejects a missing category", () => {
    expect(registrationRowSchema.safeParse({ ...validRow, category: "" }).success).toBe(false)
  })

  it("rejects an invalid email", () => {
    expect(registrationRowSchema.safeParse({ ...validRow, email: "not-an-email" }).success).toBe(
      false
    )
  })

  it("lowercases email", () => {
    const result = registrationRowSchema.safeParse({ ...validRow, email: "JANE@EXAMPLE.COM" })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.email).toBe("jane@example.com")
    }
  })

  it("rejects a non-positive seed", () => {
    expect(registrationRowSchema.safeParse({ ...validRow, seed: 0 }).success).toBe(false)
    expect(registrationRowSchema.safeParse({ ...validRow, seed: -1 }).success).toBe(false)
  })
})
