import { z } from "zod"

/**
 * Plain (non-preprocessing) schema so react-hook-form's zodResolver sees
 * matching input/output types — z.preprocess()/z.transform() give the
 * resolver a different input type than output type, which breaks
 * useForm<T>'s generic inference. Empty strings are kept as "" (not
 * coerced to undefined) for the same reason; the server action layer
 * converts "" to null before insert.
 *
 * Bulk-import rows go through a separate coercion step (see csv.ts)
 * before being validated against this same schema, since CSV cells
 * arrive as raw strings that need trimming/number-parsing first.
 */
export const registrationRowSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(120, "Name is too long"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  phone: z.string().trim().max(40, "Phone number is too long").optional().or(z.literal("")),
  category: z.string().trim().min(1, "Category is required").max(80, "Category is too long"),
  seed: z.number().int().positive().optional(),
  notes: z.string().trim().max(2000, "Notes are too long").optional().or(z.literal("")),
})

export type RegistrationRowInput = z.infer<typeof registrationRowSchema>

export const manualRegistrationSchema = registrationRowSchema

export type ManualRegistrationInput = z.infer<typeof manualRegistrationSchema>

export const REGISTRATION_STATUSES = [
  "pending",
  "confirmed",
  "waitlisted",
  "withdrawn",
] as const

export const REGISTRATION_STATUS_LABELS: Record<
  (typeof REGISTRATION_STATUSES)[number],
  string
> = {
  pending: "Pending",
  confirmed: "Confirmed",
  waitlisted: "Waitlisted",
  withdrawn: "Withdrawn",
}
