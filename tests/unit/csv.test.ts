import { describe, expect, it } from "vitest"

import { coerceParsedRow, mapCsvToRows, parseCsv } from "@/features/registrations/csv"

describe("parseCsv", () => {
  it("parses a simple CSV", () => {
    const result = parseCsv("Name,Email\nJane,jane@example.com\nJohn,john@example.com")
    expect(result).toEqual([
      ["Name", "Email"],
      ["Jane", "jane@example.com"],
      ["John", "john@example.com"],
    ])
  })

  it("handles quoted fields containing commas", () => {
    const result = parseCsv('Name,Notes\n"Doe, Jane","Likes badminton, a lot"')
    expect(result).toEqual([
      ["Name", "Notes"],
      ["Doe, Jane", "Likes badminton, a lot"],
    ])
  })

  it("handles escaped double quotes inside quoted fields", () => {
    const result = parseCsv('Name\n"Jane ""The Ace"" Player"')
    expect(result).toEqual([["Name"], ['Jane "The Ace" Player']])
  })

  it("handles CRLF line endings", () => {
    const result = parseCsv("Name,Email\r\nJane,jane@example.com\r\n")
    expect(result).toEqual([
      ["Name", "Email"],
      ["Jane", "jane@example.com"],
    ])
  })

  it("returns an empty array for empty input", () => {
    expect(parseCsv("")).toEqual([])
  })
})

describe("mapCsvToRows", () => {
  it("maps recognized header aliases case-insensitively", () => {
    const rows = parseCsv(
      "Player Name,Email Address,Mobile,Division\nJane Player,jane@example.com,555-0100,Singles"
    )
    const mapped = mapCsvToRows(rows)
    expect(mapped).toEqual([
      {
        fullName: "Jane Player",
        email: "jane@example.com",
        phone: "555-0100",
        category: "Singles",
      },
    ])
  })

  it("ignores unrecognized columns", () => {
    const rows = parseCsv("Name,Category,T-Shirt Size\nJane,Singles,M")
    const mapped = mapCsvToRows(rows)
    expect(mapped).toEqual([{ fullName: "Jane", category: "Singles" }])
  })

  it("skips fully blank rows", () => {
    const rows = parseCsv("Name,Category\nJane,Singles\n,\nJohn,Doubles")
    expect(mapCsvToRows(rows)).toHaveLength(2)
  })

  it("returns an empty array when there are no data rows", () => {
    expect(mapCsvToRows([])).toEqual([])
  })
})

describe("coerceParsedRow", () => {
  it("trims strings and parses a positive integer seed", () => {
    const result = coerceParsedRow({
      fullName: "  Jane Player  ",
      email: " jane@example.com ",
      category: "Singles",
      seed: "3",
    })
    expect(result).toEqual({
      fullName: "Jane Player",
      email: "jane@example.com",
      phone: "",
      category: "Singles",
      seed: 3,
      notes: "",
    })
  })

  it("drops a non-numeric or non-positive seed", () => {
    expect(coerceParsedRow({ fullName: "Jane", category: "Singles", seed: "abc" }).seed).toBeUndefined()
    expect(coerceParsedRow({ fullName: "Jane", category: "Singles", seed: "0" }).seed).toBeUndefined()
    expect(coerceParsedRow({ fullName: "Jane", category: "Singles", seed: "-2" }).seed).toBeUndefined()
  })

  it("defaults missing fields to empty strings", () => {
    const result = coerceParsedRow({ fullName: "Jane", category: "Singles" })
    expect(result.email).toBe("")
    expect(result.phone).toBe("")
    expect(result.notes).toBe("")
  })
})
