import { describe, expect, it } from "vitest"

import { slugify, slugifyWithSuffix } from "@/features/tournaments/utils"

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("City Open Badminton Championship")).toBe(
      "city-open-badminton-championship"
    )
  })

  it("strips non-alphanumeric characters", () => {
    expect(slugify("2026 Spring Cup! (U-19)")).toBe("2026-spring-cup-u-19")
  })

  it("trims leading and trailing hyphens", () => {
    expect(slugify("  -- Weekend Smash -- ")).toBe("weekend-smash")
  })

  it("truncates very long names to 80 characters", () => {
    const longName = "a".repeat(200)
    expect(slugify(longName).length).toBeLessThanOrEqual(80)
  })
})

describe("slugifyWithSuffix", () => {
  it("produces a slug prefixed by the slugified name", () => {
    const slug = slugifyWithSuffix("Weekend Smash")
    expect(slug.startsWith("weekend-smash-")).toBe(true)
  })

  it("produces different slugs across calls (collision avoidance)", () => {
    const a = slugifyWithSuffix("Weekend Smash")
    const b = slugifyWithSuffix("Weekend Smash")
    expect(a).not.toBe(b)
  })

  it("falls back to 'tournament' for a name with no alphanumeric characters", () => {
    const slug = slugifyWithSuffix("!!!")
    expect(slug.startsWith("tournament-")).toBe(true)
  })
})
