import { describe, expect, it } from "vitest"

import {
  buildRoundRobinSchedule,
  buildSingleEliminationBracket,
  generateFixtures,
  nextPowerOfTwo,
  orderPlayersForSeeding,
  standardSeedOrder,
  type SeededPlayer,
} from "@/features/fixtures/engine"

function players(count: number): SeededPlayer[] {
  return Array.from({ length: count }, (_, i) => ({ registrationId: `p${i + 1}` }))
}

describe("nextPowerOfTwo", () => {
  it("returns the same value for exact powers of two", () => {
    expect(nextPowerOfTwo(1)).toBe(1)
    expect(nextPowerOfTwo(2)).toBe(2)
    expect(nextPowerOfTwo(4)).toBe(4)
    expect(nextPowerOfTwo(16)).toBe(16)
  })
  it("rounds up to the next power of two otherwise", () => {
    expect(nextPowerOfTwo(3)).toBe(4)
    expect(nextPowerOfTwo(5)).toBe(8)
    expect(nextPowerOfTwo(9)).toBe(16)
    expect(nextPowerOfTwo(17)).toBe(32)
  })
})

describe("standardSeedOrder", () => {
  it("matches the well-known bracket order for size 4", () => {
    expect(standardSeedOrder(4)).toEqual([1, 4, 2, 3])
  })
  it("matches the well-known bracket order for size 8", () => {
    expect(standardSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6])
  })
  it("is a permutation of 1..size", () => {
    for (const size of [2, 4, 8, 16, 32]) {
      const order = standardSeedOrder(size)
      expect([...order].sort((a, b) => a - b)).toEqual(
        Array.from({ length: size }, (_, i) => i + 1)
      )
    }
  })
})

describe("buildSingleEliminationBracket", () => {
  it("throws for fewer than 2 players", () => {
    expect(() => buildSingleEliminationBracket(players(1))).toThrow()
    expect(() => buildSingleEliminationBracket([])).toThrow()
  })

  it("builds a single match for 2 players", () => {
    const matches = buildSingleEliminationBracket(players(2))
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({
      roundName: "Final",
      registrationId1: "p1",
      registrationId2: "p2",
      status: "scheduled",
      isBye: false,
      nextMatchKey: null,
    })
  })

  it("builds a complete 8-player bracket with no byes", () => {
    const matches = buildSingleEliminationBracket(players(8))
    // 4 quarterfinal + 2 semifinal + 1 final = 7 matches
    expect(matches).toHaveLength(7)
    expect(matches.filter((m) => m.isBye)).toHaveLength(0)
    expect(matches.filter((m) => m.roundName === "Quarterfinal")).toHaveLength(4)
    expect(matches.filter((m) => m.roundName === "Semifinal")).toHaveLength(2)
    expect(matches.filter((m) => m.roundName === "Final")).toHaveLength(1)
    // top seed plays the bottom seed in round 1
    const r1 = matches.filter((m) => m.roundNumber === 1)
    expect(r1.find((m) => m.registrationId1 === "p1")).toMatchObject({
      registrationId1: "p1",
      registrationId2: "p8",
    })
  })

  it("gives byes to the top seeds for a non-power-of-two count (5 players)", () => {
    const matches = buildSingleEliminationBracket(players(5))
    const round1 = matches.filter((m) => m.roundNumber === 1)
    // bracketSize=8, byes=3 -> 3 byes in round 1, 1 real match
    expect(round1).toHaveLength(4)
    const byes = round1.filter((m) => m.isBye)
    expect(byes).toHaveLength(3)
    // top 3 seeds (p1, p2, p3) get the byes
    const byeWinners = byes.map((m) => m.winnerRegistrationId).sort()
    expect(byeWinners).toEqual(["p1", "p2", "p3"])
    // no two byes share a match (guaranteed structurally, but assert the count of real round-1 matches too)
    expect(round1.filter((m) => !m.isBye)).toHaveLength(1)
  })

  it("cascades byes correctly through multiple rounds (3 players)", () => {
    const matches = buildSingleEliminationBracket(players(3))
    // bracketSize=4: round1 has 2 matches, 1 bye (p1) + 1 real (p2 v p3)
    const round1 = matches.filter((m) => m.roundNumber === 1)
    expect(round1).toHaveLength(2)
    expect(round1.filter((m) => m.isBye)).toHaveLength(1)
    expect(round1.find((m) => m.isBye)?.winnerRegistrationId).toBe("p1")

    // round2 (final) has one match: p1 (from bye) vs TBD (winner of p2/p3)
    const final = matches.find((m) => m.roundName === "Final")
    expect(final).toMatchObject({
      registrationId1: "p1",
      registrationId2: null,
      status: "pending",
      isBye: false,
    })
  })

  it("wires next_match_key/slot to the correct following-round match", () => {
    const matches = buildSingleEliminationBracket(players(4))
    const r1 = matches.filter((m) => m.roundNumber === 1).sort((a, b) => a.sequenceInRound - b.sequenceInRound)
    expect(r1[0].nextMatchKey).toBe("R2-0")
    expect(r1[0].nextMatchSlot).toBe(1)
    expect(r1[1].nextMatchKey).toBe("R2-0")
    expect(r1[1].nextMatchSlot).toBe(2)
    const final = matches.find((m) => m.roundName === "Final")
    expect(final?.nextMatchKey).toBeNull()
    expect(final?.nextMatchSlot).toBeNull()
  })

  it("never pairs the same player against themselves and every player appears exactly once in round 1 (16 players)", () => {
    const matches = buildSingleEliminationBracket(players(16))
    const round1 = matches.filter((m) => m.roundNumber === 1)
    const seen = new Set<string>()
    for (const m of round1) {
      if (m.registrationId1) seen.add(m.registrationId1)
      if (m.registrationId2) seen.add(m.registrationId2)
      expect(m.registrationId1).not.toBe(m.registrationId2)
    }
    expect(seen.size).toBe(16)
  })

  it("produces log2(bracketSize) rounds", () => {
    const matches = buildSingleEliminationBracket(players(6)) // bracketSize=8 -> 3 rounds
    const rounds = new Set(matches.map((m) => m.roundNumber))
    expect(rounds.size).toBe(3)
  })
})

describe("buildRoundRobinSchedule", () => {
  it("throws for fewer than 2 players", () => {
    expect(() => buildRoundRobinSchedule(players(1))).toThrow()
  })

  it("schedules every unique pair exactly once for an even count (4 players)", () => {
    const matches = buildRoundRobinSchedule(players(4))
    expect(matches).toHaveLength(6) // C(4,2)
    const pairs = new Set(
      matches.map((m) => [m.registrationId1, m.registrationId2].sort().join("-"))
    )
    expect(pairs.size).toBe(6)
    // 3 rounds, 2 matches each
    expect(new Set(matches.map((m) => m.roundNumber)).size).toBe(3)
  })

  it("schedules every unique pair exactly once for an odd count (5 players), with each player sitting out exactly one round", () => {
    const matches = buildRoundRobinSchedule(players(5))
    expect(matches).toHaveLength(10) // C(5,2)
    const pairs = new Set(
      matches.map((m) => [m.registrationId1, m.registrationId2].sort().join("-"))
    )
    expect(pairs.size).toBe(10)

    // 5 rounds; each round has 2 matches (one player sits out)
    const rounds = new Set(matches.map((m) => m.roundNumber))
    expect(rounds.size).toBe(5)
    for (const round of rounds) {
      expect(matches.filter((m) => m.roundNumber === round)).toHaveLength(2)
    }

    // every player appears in exactly 4 matches (plays everyone else once)
    for (const p of players(5)) {
      const appearances = matches.filter(
        (m) => m.registrationId1 === p.registrationId || m.registrationId2 === p.registrationId
      )
      expect(appearances).toHaveLength(4)
    }
  })

  it("never schedules a bye as a match and never pairs a player against themselves", () => {
    const matches = buildRoundRobinSchedule(players(7))
    for (const m of matches) {
      expect(m.registrationId1).not.toBeNull()
      expect(m.registrationId2).not.toBeNull()
      expect(m.registrationId1).not.toBe(m.registrationId2)
      expect(m.status).toBe("scheduled")
      expect(m.isBye).toBe(false)
    }
  })
})

describe("orderPlayersForSeeding", () => {
  it("orders by explicit seed ascending first", () => {
    const result = orderPlayersForSeeding([
      { registrationId: "a", seed: 3, createdAt: "2026-01-01" },
      { registrationId: "b", seed: 1, createdAt: "2026-01-02" },
      { registrationId: "c", seed: 2, createdAt: "2026-01-03" },
    ])
    expect(result.map((p) => p.registrationId)).toEqual(["b", "c", "a"])
  })

  it("places unseeded players after seeded ones, in registration order", () => {
    const result = orderPlayersForSeeding([
      { registrationId: "unseeded-early", seed: null, createdAt: "2026-01-01" },
      { registrationId: "seeded", seed: 1, createdAt: "2026-01-05" },
      { registrationId: "unseeded-late", seed: null, createdAt: "2026-01-02" },
    ])
    expect(result.map((p) => p.registrationId)).toEqual([
      "seeded",
      "unseeded-early",
      "unseeded-late",
    ])
  })
})

describe("generateFixtures", () => {
  it("dispatches to the bracket builder for single_elimination", () => {
    const matches = generateFixtures("single_elimination", players(4))
    expect(matches.some((m) => m.roundName === "Final")).toBe(true)
  })
  it("dispatches to the round-robin builder for round_robin", () => {
    const matches = generateFixtures("round_robin", players(4))
    expect(matches.every((m) => m.roundName.startsWith("Round "))).toBe(true)
  })
})
