import { defineConfig, devices } from "@playwright/test"

// All current e2e specs require a live Supabase project (see
// tests/e2e/tournament-creation.spec.ts) and self-skip via test.skip()
// when these aren't set. Without them, the app fails fast on every
// request (correct — an unconfigured backend should not serve traffic),
// so starting the webServer would just hang until Playwright's timeout.
// Skip standing it up at all in that case so `npm run test:e2e` fails
// fast with a clear reason instead of a 120s timeout.
const hasSupabaseEnv = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
  ],
  webServer: hasSupabaseEnv
    ? {
        command: "npm run build && npm run start",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      }
    : undefined,
})
