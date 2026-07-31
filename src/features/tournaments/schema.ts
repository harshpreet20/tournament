import { z } from "zod"

export const TOURNAMENT_FORMATS = [
  "single_elimination",
  "double_elimination",
  "round_robin",
  "swiss",
  "league",
  "group_stage",
] as const

export const TOURNAMENT_FORMAT_LABELS: Record<
  (typeof TOURNAMENT_FORMATS)[number],
  string
> = {
  single_elimination: "Single elimination",
  double_elimination: "Double elimination",
  round_robin: "Round robin",
  swiss: "Swiss",
  league: "League",
  group_stage: "Group stage",
}

export const TOURNAMENT_VISIBILITIES = ["public", "private", "unlisted"] as const

export const createTournamentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, "Name must be at least 3 characters")
      .max(120, "Name is too long"),
    format: z.enum(TOURNAMENT_FORMATS, {
      message: "Select a tournament format",
    }),
    visibility: z.enum(TOURNAMENT_VISIBILITIES),
    venue: z
      .string()
      .trim()
      .max(200, "Venue is too long")
      .optional()
      .or(z.literal("")),
    description: z
      .string()
      .trim()
      .max(2000, "Description is too long")
      .optional()
      .or(z.literal("")),
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  })

export type CreateTournamentInput = z.infer<typeof createTournamentSchema>
