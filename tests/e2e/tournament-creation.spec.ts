import { test, expect } from "@playwright/test"

/**
 * End-to-end smoke test for the Milestone 1 vertical slice: sign up,
 * land on the dashboard, create a tournament, and see it listed.
 *
 * Requires a real Supabase project (NEXT_PUBLIC_SUPABASE_URL /
 * NEXT_PUBLIC_SUPABASE_ANON_KEY) with the migrations in
 * supabase/migrations applied, and email confirmation disabled for the
 * test project so sign-up logs the user in immediately. Skipped
 * automatically when those env vars aren't present (e.g. this sandboxed
 * environment, which has no live Supabase project attached).
 */
const hasSupabaseEnv = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)

test.skip(!hasSupabaseEnv, "Requires a live Supabase project — see file header.")

test("sign up, create a tournament, and see it on the dashboard", async ({ page }) => {
  const uniqueEmail = `e2e-${Date.now()}@example.com`
  const tournamentName = `E2E Test Cup ${Date.now()}`

  await page.goto("/sign-up")
  await page.getByLabel(/full name/i).fill("E2E Test Organizer")
  await page.getByLabel(/email/i).fill(uniqueEmail)
  await page.getByLabel(/password/i).fill("password1234")
  await page.getByRole("button", { name: /create account/i }).click()

  await expect(page).toHaveURL(/\/dashboard/)

  await page.getByRole("link", { name: /new tournament|create your first tournament/i }).click()
  await expect(page).toHaveURL(/\/dashboard\/tournaments\/new/)

  await page.getByLabel(/tournament name/i).fill(tournamentName)
  await page.getByLabel(/start date/i).fill("2026-09-01")
  await page.getByLabel(/end date/i).fill("2026-09-03")
  await page.getByRole("button", { name: /create tournament/i }).click()

  await expect(page).toHaveURL(/\/dashboard\/tournaments\/[a-z0-9-]+/)
  await expect(page.getByRole("heading", { name: tournamentName })).toBeVisible()

  await page.goto("/dashboard")
  await expect(page.getByText(tournamentName)).toBeVisible()
})
