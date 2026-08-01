/**
 * Pure badminton scoring rules — no I/O. This is the executable spec
 * for the game/match-completion logic that also lives, independently,
 * inside the `record_point()` Postgres function (see
 * supabase/migrations/0009_match_scoring.sql). The database function is
 * the authoritative mutation path (it has to be — atomic, row-locked,
 * RLS-enforced); this module exists so the same rules can be unit
 * tested in isolation and reused for client-side display hints ("game
 * point", "match point") without waiting on a round trip.
 *
 * Keep the two in sync by hand — there is no code generation between
 * SQL and TypeScript here. If you change one, change the other, and
 * re-run this file's tests as the check.
 */

export const POINTS_TO_WIN_GAME = 21
export const GAME_POINT_CAP = 30
export const GAMES_TO_WIN_MATCH = 2

export type Side = 1 | 2

export interface GameScore {
  side1Score: number
  side2Score: number
}

/** The side that has won this game's score, or null if it's still in progress. */
export function gameWinner({ side1Score, side2Score }: GameScore): Side | null {
  if (side1Score < POINTS_TO_WIN_GAME && side2Score < POINTS_TO_WIN_GAME) return null
  if (side1Score >= GAME_POINT_CAP) return 1
  if (side2Score >= GAME_POINT_CAP) return 2
  if (side1Score - side2Score >= 2) return 1
  if (side2Score - side1Score >= 2) return 2
  return null
}

export function isGameOver(score: GameScore): boolean {
  return gameWinner(score) !== null
}

/** True if the side one point away from this score would win the game as of that side scoring. */
export function isGamePoint(score: GameScore, side: Side): boolean {
  if (isGameOver(score)) return false
  const next: GameScore =
    side === 1
      ? { side1Score: score.side1Score + 1, side2Score: score.side2Score }
      : { side1Score: score.side1Score, side2Score: score.side2Score + 1 }
  return gameWinner(next) === side
}

export interface CompletedGame {
  winnerSide: Side
}

/** Games won per side, and the match winner once one side reaches GAMES_TO_WIN_MATCH. */
export function matchProgress(completedGames: CompletedGame[]): {
  gamesWonSide1: number
  gamesWonSide2: number
  matchWinner: Side | null
} {
  const gamesWonSide1 = completedGames.filter((g) => g.winnerSide === 1).length
  const gamesWonSide2 = completedGames.filter((g) => g.winnerSide === 2).length

  let matchWinner: Side | null = null
  if (gamesWonSide1 >= GAMES_TO_WIN_MATCH) matchWinner = 1
  else if (gamesWonSide2 >= GAMES_TO_WIN_MATCH) matchWinner = 2

  return { gamesWonSide1, gamesWonSide2, matchWinner }
}

export function isMatchPoint(
  score: GameScore,
  side: Side,
  completedGames: CompletedGame[]
): boolean {
  if (!isGamePoint(score, side)) return false
  const { gamesWonSide1, gamesWonSide2 } = matchProgress(completedGames)
  const gamesWonByThisSide = side === 1 ? gamesWonSide1 : gamesWonSide2
  return gamesWonByThisSide === GAMES_TO_WIN_MATCH - 1
}
