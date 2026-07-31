import { describe, expect, it } from "vitest"

import { signInSchema, signUpSchema } from "@/features/auth/schema"

describe("signUpSchema", () => {
  it("accepts a valid sign-up payload", () => {
    const result = signUpSchema.safeParse({
      fullName: "Jane Player",
      email: "jane@example.com",
      password: "supersecret",
    })
    expect(result.success).toBe(true)
  })

  it("rejects a short password", () => {
    const result = signUpSchema.safeParse({
      fullName: "Jane Player",
      email: "jane@example.com",
      password: "short",
    })
    expect(result.success).toBe(false)
  })

  it("rejects an invalid email", () => {
    const result = signUpSchema.safeParse({
      fullName: "Jane Player",
      email: "not-an-email",
      password: "supersecret",
    })
    expect(result.success).toBe(false)
  })

  it("rejects an empty full name", () => {
    const result = signUpSchema.safeParse({
      fullName: "",
      email: "jane@example.com",
      password: "supersecret",
    })
    expect(result.success).toBe(false)
  })

  it("trims whitespace from full name and email", () => {
    const result = signUpSchema.safeParse({
      fullName: "  Jane Player  ",
      email: "  jane@example.com  ",
      password: "supersecret",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.fullName).toBe("Jane Player")
      expect(result.data.email).toBe("jane@example.com")
    }
  })
})

describe("signInSchema", () => {
  it("accepts a valid sign-in payload", () => {
    const result = signInSchema.safeParse({
      email: "jane@example.com",
      password: "anything",
    })
    expect(result.success).toBe(true)
  })

  it("rejects an empty password", () => {
    const result = signInSchema.safeParse({
      email: "jane@example.com",
      password: "",
    })
    expect(result.success).toBe(false)
  })
})
