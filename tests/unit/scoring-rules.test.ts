import { describe, expect, it } from "vitest"

import {
  gameWinner,
  isGameOver,
  isGamePoint,
  isMatchPoint,
  matchProgress,
} from "@/features/scoring/rules"

describe("gameWinner", () => {
  it("returns null while both sides are under 21", () => {
    expect(gameWinner({ side1Score: 10, side2Score: 8 })).toBeNull()
    expect(gameWinner({ side1Score: 20, side2Score: 20 })).toBeNull()
  })

  it("declares a winner at 21 with a 2-point lead", () => {
    expect(gameWinner({ side1Score: 21, side2Score: 15 })).toBe(1)
    expect(gameWinner({ side1Score: 15, side2Score: 21 })).toBe(2)
  })

  it("requires a 2-point lead past 21 (deuce)", () => {
    expect(gameWinner({ side1Score: 21, side2Score: 20 })).toBeNull()
    expect(gameWinner({ side1Score: 22, side2Score: 20 })).toBe(1)
    expect(gameWinner({ side1Score: 25, side2Score: 24 })).toBeNull()
    expect(gameWinner({ side1Score: 26, side2Score: 24 })).toBe(1)
  })

  it("caps at 30 — 30 wins outright regardless of the opponent's score", () => {
    expect(gameWinner({ side1Score: 30, side2Score: 29 })).toBe(1)
    expect(gameWinner({ side1Score: 29, side2Score: 30 })).toBe(2)
  })

  it("is symmetric for side 2", () => {
    expect(gameWinner({ side1Score: 18, side2Score: 21 })).toBe(2)
  })
})

describe("isGameOver", () => {
  it("mirrors gameWinner", () => {
    expect(isGameOver({ side1Score: 21, side2Score: 10 })).toBe(true)
    expect(isGameOver({ side1Score: 20, side2Score: 19 })).toBe(false)
  })
})

describe("isGamePoint", () => {
  it("is true when one more point for that side wins the game", () => {
    expect(isGamePoint({ side1Score: 20, side2Score: 15 }, 1)).toBe(true)
    expect(isGamePoint({ side1Score: 20, side2Score: 19 }, 1)).toBe(true) // 21-19 wins
  })

  it("is false when one more point would not yet win (deuce still open)", () => {
    expect(isGamePoint({ side1Score: 20, side2Score: 20 }, 1)).toBe(false) // -> 21-20, not over
  })

  it("is false for the side that is not about to win", () => {
    expect(isGamePoint({ side1Score: 20, side2Score: 10 }, 2)).toBe(false)
  })

  it("is false once the game is already over", () => {
    expect(isGamePoint({ side1Score: 21, side2Score: 10 }, 1)).toBe(false)
  })

  it("is true right at the 30-cap boundary", () => {
    expect(isGamePoint({ side1Score: 29, side2Score: 29 }, 1)).toBe(true) // -> 30-29 wins
  })
})

describe("matchProgress", () => {
  it("counts games won per side", () => {
    const result = matchProgress([{ winnerSide: 1 }, { winnerSide: 2 }, { winnerSide: 1 }])
    expect(result.gamesWonSide1).toBe(2)
    expect(result.gamesWonSide2).toBe(1)
    expect(result.matchWinner).toBe(1)
  })

  it("has no winner before either side reaches 2 games", () => {
    const result = matchProgress([{ winnerSide: 1 }])
    expect(result.matchWinner).toBeNull()
  })

  it("declares no winner for an empty game list", () => {
    expect(matchProgress([]).matchWinner).toBeNull()
  })
})

describe("isMatchPoint", () => {
  it("is true when the side is one point from winning both the game and the match", () => {
    // side 1 already won 1 game; up 20-15 in game 2 -> next point wins the game AND the match
    expect(isMatchPoint({ side1Score: 20, side2Score: 15 }, 1, [{ winnerSide: 1 }])).toBe(true)
  })

  it("is false (just game point) when winning this game would not yet win the match", () => {
    // side 1 has 0 games won; winning this game only makes it 1-0, not match point
    expect(isMatchPoint({ side1Score: 20, side2Score: 15 }, 1, [])).toBe(false)
  })

  it("is false when it isn't even game point", () => {
    expect(isMatchPoint({ side1Score: 10, side2Score: 10 }, 1, [{ winnerSide: 1 }])).toBe(false)
  })
})
