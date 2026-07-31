import "server-only"

import { createClient } from "@/lib/supabase/server"

/** Whether the current session user holds the global platform_admin role. */
export async function isCurrentUserPlatformAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return false

  const { data, error } = await supabase
    .from("user_roles")
    .select("id")
    .eq("user_id", user.id)
    .eq("role", "platform_admin")
    .maybeSingle()

  if (error) return false
  return data !== null
}
