/**
 * Next.js uses thrown errors carrying a `digest` for its own control flow
 * (redirect(), notFound(), and bailing a route from static to dynamic
 * rendering). Any try/catch that wraps code calling into Next-aware APIs
 * (cookies(), redirect(), a Supabase server client, etc.) MUST re-throw
 * these rather than swallow them, or it will break redirects/not-found
 * pages and silently disable Next's static/dynamic rendering detection.
 */
export function isNextControlFlowError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    ((error as { digest: string }).digest === "DYNAMIC_SERVER_USAGE" ||
      (error as { digest: string }).digest.startsWith("NEXT_"))
  )
}
