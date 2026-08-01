"use client"

import { useEffect, useState, useTransition } from "react"
import { toast } from "sonner"
import { Pause, Play, Undo2 } from "lucide-react"

import { createClient } from "@/lib/supabase/client"
import {
  pauseMatch,
  resumeMatch,
  scorePoint,
  startLive,
  startWarmup,
  undoPoint,
} from "@/features/scoring/actions"
import { isGamePoint, isMatchPoint, type CompletedGame } from "@/features/scoring/rules"
import { RetirementDialog } from "@/features/scoring/components/retirement-dialog"
import { WalkoverButton } from "@/features/courts/components/walkover-button"
import type { MatchGameRow } from "@/features/scoring/queries"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import type { Database } from "@/types/database.types"

type MatchRow = Database["public"]["Tables"]["matches"]["Row"]

function PointButton({
  disabled,
  onClick,
  isPending,
  score,
  label,
  hint,
}: {
  disabled: boolean
  onClick: () => void
  isPending: boolean
  score: number
  label: string
  hint: string | null
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isPending}
      className="flex flex-1 flex-col items-center gap-2 rounded-xl border bg-card px-4 py-8 transition-colors active:bg-muted disabled:pointer-events-none disabled:opacity-60"
    >
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <span className="text-6xl font-semibold tabular-nums">{score}</span>
      <span className="h-5 text-xs font-medium text-primary">{hint}</span>
    </button>
  )
}

export function Scoreboard({
  matchId,
  tournamentSlug,
  initialMatch,
  initialGames,
  player1Name,
  player2Name,
}: {
  matchId: string
  tournamentSlug: string
  initialMatch: MatchRow
  initialGames: MatchGameRow[]
  player1Name: string | null
  player2Name: string | null
}) {
  const [match, setMatch] = useState(initialMatch)
  const [games, setGames] = useState(initialGames)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`match-scoring-${matchId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches", filter: `id=eq.${matchId}` },
        (payload) => {
          if (payload.eventType !== "DELETE") setMatch(payload.new as MatchRow)
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "match_games", filter: `match_id=eq.${matchId}` },
        (payload) => {
          setGames((current) => {
            if (payload.eventType === "DELETE") {
              return current.filter((g) => g.id !== (payload.old as MatchGameRow).id)
            }
            const updated = payload.new as MatchGameRow
            const withoutUpdated = current.filter((g) => g.id !== updated.id)
            return [...withoutUpdated, updated].sort((a, b) => a.game_number - b.game_number)
          })
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [matchId])

  const currentGame = [...games].reverse().find((g) => g.status === "in_progress") ?? null
  const completedGames: CompletedGame[] = games
    .filter((g) => g.status === "completed" && g.winner_side)
    .map((g) => ({ winnerSide: g.winner_side as 1 | 2 }))

  function runAction(action: () => Promise<{ error: string | null }>) {
    startTransition(async () => {
      const result = await action()
      if (result.error) toast.error(result.error)
    })
  }

  if (!match.registration_id_1 || !match.registration_id_2) {
    return (
      <p className="rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
        Both players must be determined before this match can start.
      </p>
    )
  }

  const player1 = { id: match.registration_id_1, name: player1Name ?? "Player 1" }
  const player2 = { id: match.registration_id_2, name: player2Name ?? "Player 2" }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant="outline" className="capitalize">
          {match.status}
        </Badge>
        {games.filter((g) => g.status === "completed").length > 0 ? (
          <div className="flex gap-2 text-sm text-muted-foreground">
            {games
              .filter((g) => g.status === "completed")
              .map((g) => (
                <span key={g.id}>
                  G{g.game_number}: {g.side1_score}-{g.side2_score}
                </span>
              ))}
          </div>
        ) : null}
      </div>

      {match.status === "scheduled" ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-12">
          <p className="text-sm text-muted-foreground">
            {player1.name} vs {player2.name}
          </p>
          <div className="flex gap-2">
            <Button onClick={() => runAction(() => startWarmup(matchId, tournamentSlug))} disabled={isPending}>
              Start warmup
            </Button>
            <WalkoverButton matchId={matchId} tournamentSlug={tournamentSlug} player1={player1} player2={player2} />
          </div>
        </div>
      ) : match.status === "warmup" ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-12">
          <p className="text-sm text-muted-foreground">
            {player1.name} vs {player2.name} — warming up
          </p>
          <Button onClick={() => runAction(() => startLive(matchId, tournamentSlug))} disabled={isPending}>
            <Play className="size-4" />
            Begin play
          </Button>
        </div>
      ) : match.status === "live" || match.status === "paused" ? (
        <div className="space-y-4">
          <div className="flex gap-3">
            <PointButton
              label={player1.name}
              score={currentGame?.side1_score ?? 0}
              disabled={match.status !== "live" || !currentGame}
              isPending={isPending}
              onClick={() => runAction(() => scorePoint(matchId, tournamentSlug, 1))}
              hint={
                currentGame &&
                isMatchPoint(
                  { side1Score: currentGame.side1_score, side2Score: currentGame.side2_score },
                  1,
                  completedGames
                )
                  ? "Match point"
                  : currentGame &&
                      isGamePoint(
                        { side1Score: currentGame.side1_score, side2Score: currentGame.side2_score },
                        1
                      )
                    ? "Game point"
                    : null
              }
            />
            <PointButton
              label={player2.name}
              score={currentGame?.side2_score ?? 0}
              disabled={match.status !== "live" || !currentGame}
              isPending={isPending}
              onClick={() => runAction(() => scorePoint(matchId, tournamentSlug, 2))}
              hint={
                currentGame &&
                isMatchPoint(
                  { side1Score: currentGame.side1_score, side2Score: currentGame.side2_score },
                  2,
                  completedGames
                )
                  ? "Match point"
                  : currentGame &&
                      isGamePoint(
                        { side1Score: currentGame.side1_score, side2Score: currentGame.side2_score },
                        2
                      )
                    ? "Game point"
                    : null
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => runAction(() => undoPoint(matchId, tournamentSlug))}
              disabled={isPending || match.status !== "live"}
            >
              <Undo2 className="size-3.5" />
              Undo
            </Button>
            {match.status === "live" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => runAction(() => pauseMatch(matchId, tournamentSlug))}
                disabled={isPending}
              >
                <Pause className="size-3.5" />
                Pause
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => runAction(() => resumeMatch(matchId, tournamentSlug))}
                disabled={isPending}
              >
                <Play className="size-3.5" />
                Resume
              </Button>
            )}
            <RetirementDialog
              matchId={matchId}
              tournamentSlug={tournamentSlug}
              player1={player1}
              player2={player2}
            />
          </div>
        </div>
      ) : match.status === "completed" ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border py-12 text-center">
          <p className="text-sm text-muted-foreground capitalize">{match.resolution ?? "played"}</p>
          <p className="text-lg font-medium">
            {match.winner_registration_id === player1.id ? player1.name : player2.name} won
          </p>
        </div>
      ) : null}
    </div>
  )
}
