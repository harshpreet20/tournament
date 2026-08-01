import { z } from "zod"

export const createCourtSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Court name is required")
    .max(40, "Court name is too long"),
})

export type CreateCourtInput = z.infer<typeof createCourtSchema>

export const COURT_STATUSES = ["available", "paused", "closed"] as const

export const COURT_STATUS_LABELS: Record<(typeof COURT_STATUSES)[number], string> = {
  available: "Available",
  paused: "Paused",
  closed: "Closed",
}
