import { create } from "zustand"

import type { AppRole } from "@/types/database.types"

export interface SessionUser {
  id: string
  email: string | null
  fullName: string
  isPlatformAdmin: boolean
  tournamentRoles: Array<{ tournamentId: string; role: AppRole }>
}

interface SessionState {
  user: SessionUser | null
  setUser: (user: SessionUser | null) => void
}

/**
 * Client-side mirror of the authenticated user, hydrated once from a
 * Server Component on load. Used only for UI affordances (nav, role
 * badges) — never as the source of truth for authorization, which is
 * always enforced by RLS on the server.
 */
export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}))
