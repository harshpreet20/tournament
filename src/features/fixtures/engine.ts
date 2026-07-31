/**
 * Pure fixture-generation engine — no I/O, no framework dependencies.
 * Given an ordered list of players, produces a fully-wired set of
 * matches. Callers (features/fixtures/actions.ts) are responsible for
 * turning the logical `key`/`nextMatchKey` references into real
 * database UUIDs and persisting the result.
 *
 * Only single elimination and round robin are implemented. Double
 * elimination, Swiss, league, and group stage are deliberately out of
 * scope for this milestone — see docs/milestones/m3-fixture-engine.md
 * for why each doesn't fit the "generate everything up front" model
 * this engine uses (Swiss and league both require results from prior
 * rounds to generate the next; double elimination needs a second,
 * loser-bracket engine; group stage is group assignment + round robin
 * per group + a knockout stage, i.e. three of these composed).
 */

export interface SeededPlayer {
  registrationId: string
}

export type GeneratedMatchStatus = "pending" | "scheduled" | "completed"

export interface GeneratedMatch {
  /** Logical key, unique within one generation run (e.g. "R2-1"). Not a database id. */
  key: string
  roundNumber: number
  roundName: string
  sequenceInRound: number
  registrationId1: string | null
  registrationId2: string | null
  winnerRegistrationId: string | null
  isBye: boolean
  /** Logical key of the match this winner advances to. Single elimination only. */
  nextMatchKey: string | null
  nextMatchSlot: 1 | 2 | null
  status: GeneratedMatchStatus
}

export const SUPPORTED_FIXTURE_FORMATS = ["single_elimination", "round_robin"] as const
export type SupportedFixtureFormat = (typeof SUPPORTED_FIXTURE_FORMATS)[number]

export function isSupportedFixtureFormat(format: string): format is SupportedFixtureFormat {
  return (SUPPORTED_FIXTURE_FORMATS as readonly string[]).includes(format)
}

const MIN_PLAYERS = 2

/** Smallest power of two >= n. */
export function nextPowerOfTwo(n: number): number {
  let size = 1
  while (size < n) size *= 2
  return size
}

/**
 * Standard ("NCAA-style") bracket seed order: standardSeedOrder(size)[slotIndex]
 * gives the seed NUMBER (1 = best) that belongs in that bracket slot, such
 * that adjacent slots always pair the strongest available seed against the
 * weakest, and byes (seeds beyond the real player count) are guaranteed to
 * land opposite the top seeds without ever pairing two byes together.
 */
export function standardSeedOrder(size: number): number[] {
  if (size <= 1) return [1]
  const prev = standardSeedOrder(size / 2)
  const result: number[] = []
  for (const seed of prev) {
    result.push(seed)
    result.push(size + 1 - seed)
  }
  return result
}

function roundNameForSlotCount(slotCount: number): string {
  if (slotCount === 2) return "Final"
  if (slotCount === 4) return "Semifinal"
  if (slotCount === 8) return "Quarterfinal"
  return `Round of ${slotCount}`
}

type Slot = { kind: "player"; id: string } | { kind: "bye" } | { kind: "tbd" }

/**
 * Builds a single-elimination bracket. Byes are awarded to the top
 * seeds (per standardSeedOrder) when the player count isn't a power of
 * two, and cascade correctly through however many rounds are needed —
 * see the module-level algorithm proof in
 * docs/milestones/m3-fixture-engine.md.
 */
export function buildSingleEliminationBracket(players: SeededPlayer[]): GeneratedMatch[] {
  if (players.length < MIN_PLAYERS) {
    throw new Error(`At least ${MIN_PLAYERS} players are required to generate a bracket`)
  }

  const bracketSize = nextPowerOfTwo(players.length)
  const seedOrder = standardSeedOrder(bracketSize)

  let currentSlots: Slot[] = seedOrder.map((seedNumber) =>
    seedNumber <= players.length
      ? { kind: "player", id: players[seedNumber - 1].registrationId }
      : { kind: "bye" }
  )

  const matches: GeneratedMatch[] = []
  let roundNumber = 1

  while (currentSlots.length >= 2) {
    const roundName = roundNameForSlotCount(currentSlots.length)
    const matchesInRound = currentSlots.length / 2
    const nextSlots: Slot[] = []

    for (let i = 0; i < matchesInRound; i += 1) {
      const a = currentSlots[i * 2]
      const b = currentSlots[i * 2 + 1]
      const key = `R${roundNumber}-${i}`

      if (a.kind === "bye" && b.kind === "bye") {
        throw new Error("Invariant violated: two byes paired in the same match")
      }

      if (a.kind === "player" && b.kind === "player") {
        matches.push({
          key,
          roundNumber,
          roundName,
          sequenceInRound: i,
          registrationId1: a.id,
          registrationId2: b.id,
          winnerRegistrationId: null,
          isBye: false,
          nextMatchKey: null,
          nextMatchSlot: null,
          status: "scheduled",
        })
        nextSlots.push({ kind: "tbd" })
      } else if (a.kind === "bye" || b.kind === "bye") {
        const winner = a.kind === "player" ? a : (b as Extract<Slot, { kind: "player" }>)
        matches.push({
          key,
          roundNumber,
          roundName,
          sequenceInRound: i,
          registrationId1: a.kind === "player" ? a.id : null,
          registrationId2: b.kind === "player" ? b.id : null,
          winnerRegistrationId: winner.id,
          isBye: true,
          nextMatchKey: null,
          nextMatchSlot: null,
          status: "completed",
        })
        nextSlots.push({ kind: "player", id: winner.id })
      } else {
        // At least one side is "tbd" (waiting on a still-unplayed feeder
        // match) and the other is either a known player or also tbd.
        matches.push({
          key,
          roundNumber,
          roundName,
          sequenceInRound: i,
          registrationId1: a.kind === "player" ? a.id : null,
          registrationId2: b.kind === "player" ? b.id : null,
          winnerRegistrationId: null,
          isBye: false,
          nextMatchKey: null,
          nextMatchSlot: null,
          status: "pending",
        })
        nextSlots.push({ kind: "tbd" })
      }
    }

    currentSlots = nextSlots
    roundNumber += 1
  }

  const totalRounds = roundNumber - 1
  for (const match of matches) {
    if (match.roundNumber < totalRounds) {
      match.nextMatchKey = `R${match.roundNumber + 1}-${Math.floor(match.sequenceInRound / 2)}`
      match.nextMatchSlot = match.sequenceInRound % 2 === 0 ? 1 : 2
    }
  }

  return matches
}

/**
 * Builds a full round-robin schedule via the standard circle method: one
 * player fixed, the rest rotate each round. An odd player count gets a
 * synthetic bye slot — the player paired with it simply sits out that
 * round (no match row is generated for a bye).
 */
export function buildRoundRobinSchedule(players: SeededPlayer[]): GeneratedMatch[] {
  if (players.length < MIN_PLAYERS) {
    throw new Error(`At least ${MIN_PLAYERS} players are required to generate a schedule`)
  }

  const ids: (string | null)[] = players.map((p) => p.registrationId)
  if (ids.length % 2 !== 0) ids.push(null)

  const n = ids.length
  const numRounds = n - 1
  const half = n / 2
  const matches: GeneratedMatch[] = []

  let current = ids.slice()

  for (let round = 1; round <= numRounds; round += 1) {
    let sequence = 0
    for (let i = 0; i < half; i += 1) {
      const a = current[i]
      const b = current[n - 1 - i]
      if (a !== null && b !== null) {
        matches.push({
          key: `RR${round}-${sequence}`,
          roundNumber: round,
          roundName: `Round ${round}`,
          sequenceInRound: sequence,
          registrationId1: a,
          registrationId2: b,
          winnerRegistrationId: null,
          isBye: false,
          nextMatchKey: null,
          nextMatchSlot: null,
          status: "scheduled",
        })
        sequence += 1
      }
    }

    const rest = current.slice(1)
    const last = rest.pop()
    if (last !== undefined) rest.unshift(last)
    current = [current[0], ...rest]
  }

  return matches
}

/**
 * Orders confirmed registrations for seeding: explicit `seed` ascending
 * first (1 = best), then unseeded players in registration order.
 */
export function orderPlayersForSeeding(
  registrations: Array<{ registrationId: string; seed: number | null; createdAt: string }>
): SeededPlayer[] {
  return [...registrations]
    .sort((a, b) => {
      if (a.seed !== null && b.seed !== null) return a.seed - b.seed
      if (a.seed !== null) return -1
      if (b.seed !== null) return 1
      return a.createdAt.localeCompare(b.createdAt)
    })
    .map((r) => ({ registrationId: r.registrationId }))
}

export function generateFixtures(
  format: SupportedFixtureFormat,
  players: SeededPlayer[]
): GeneratedMatch[] {
  if (format === "single_elimination") return buildSingleEliminationBracket(players)
  return buildRoundRobinSchedule(players)
}
