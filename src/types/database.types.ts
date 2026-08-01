/**
 * Hand-authored to mirror supabase/migrations/*.sql exactly.
 *
 * Once this project is linked to a live Supabase instance, regenerate
 * with the Supabase CLI and replace this file wholesale:
 *
 *   supabase gen types typescript --linked > src/types/database.types.ts
 *
 * Until then, any migration change MUST be reflected here in the same
 * commit — this file is what gives the rest of the app compile-time
 * safety against the schema.
 */

export type AppRole =
  | "platform_admin"
  | "organizer"
  | "referee"
  | "court_manager"

export type TournamentFormat =
  | "single_elimination"
  | "double_elimination"
  | "round_robin"
  | "swiss"
  | "league"
  | "group_stage"

export type TournamentStatus =
  | "draft"
  | "registration_open"
  | "scheduled"
  | "live"
  | "paused"
  | "completed"
  | "cancelled"

export type TournamentVisibility = "public" | "private" | "unlisted"

export type RegistrationStatus =
  | "pending"
  | "confirmed"
  | "waitlisted"
  | "withdrawn"

export type RegistrationSource = "manual" | "csv_upload" | "excel_upload"

export type MatchStatus = "pending" | "scheduled" | "warmup" | "live" | "paused" | "completed"

export type MatchResolution = "bye" | "walkover" | "retirement" | "played"

export type GameStatus = "in_progress" | "completed"

export type CourtStatus = "available" | "paused" | "closed"

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string
          avatar_url: string | null
          phone: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          full_name: string
          avatar_url?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          full_name?: string
          avatar_url?: string | null
          phone?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          user_id: string
          tournament_id: string | null
          role: AppRole
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          tournament_id?: string | null
          role: AppRole
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          tournament_id?: string | null
          role?: AppRole
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_tournament_id_fkey"
            columns: ["tournament_id"]
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          }
        ]
      }
      tournaments: {
        Row: {
          id: string
          organizer_id: string
          name: string
          slug: string
          format: TournamentFormat
          status: TournamentStatus
          visibility: TournamentVisibility
          venue: string | null
          description: string | null
          start_date: string
          end_date: string
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          organizer_id: string
          name: string
          slug: string
          format: TournamentFormat
          status?: TournamentStatus
          visibility?: TournamentVisibility
          venue?: string | null
          description?: string | null
          start_date: string
          end_date: string
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          organizer_id?: string
          name?: string
          slug?: string
          format?: TournamentFormat
          status?: TournamentStatus
          visibility?: TournamentVisibility
          venue?: string | null
          description?: string | null
          start_date?: string
          end_date?: string
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          id: number
          table_name: string
          row_id: string
          action: string
          actor_id: string | null
          old_data: Json | null
          new_data: Json | null
          created_at: string
        }
        Insert: {
          id?: number
          table_name: string
          row_id: string
          action: string
          actor_id?: string | null
          old_data?: Json | null
          new_data?: Json | null
          created_at?: string
        }
        Update: {
          id?: number
          table_name?: string
          row_id?: string
          action?: string
          actor_id?: string | null
          old_data?: Json | null
          new_data?: Json | null
          created_at?: string
        }
        Relationships: []
      }
      tournament_registrations: {
        Row: {
          id: string
          tournament_id: string
          full_name: string
          email: string | null
          phone: string | null
          category: string
          partner_registration_id: string | null
          seed: number | null
          status: RegistrationStatus
          source: RegistrationSource
          import_batch_id: string | null
          linked_profile_id: string | null
          notes: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          tournament_id: string
          full_name: string
          email?: string | null
          phone?: string | null
          category: string
          partner_registration_id?: string | null
          seed?: number | null
          status?: RegistrationStatus
          source?: RegistrationSource
          import_batch_id?: string | null
          linked_profile_id?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          tournament_id?: string
          full_name?: string
          email?: string | null
          phone?: string | null
          category?: string
          partner_registration_id?: string | null
          seed?: number | null
          status?: RegistrationStatus
          source?: RegistrationSource
          import_batch_id?: string | null
          linked_profile_id?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_registrations_tournament_id_fkey"
            columns: ["tournament_id"]
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_partner_registration_id_fkey"
            columns: ["partner_registration_id"]
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_linked_profile_id_fkey"
            columns: ["linked_profile_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      matches: {
        Row: {
          id: string
          tournament_id: string
          category: string
          format: TournamentFormat
          round_number: number
          round_name: string
          sequence_in_round: number
          registration_id_1: string | null
          registration_id_2: string | null
          winner_registration_id: string | null
          is_bye: boolean
          next_match_id: string | null
          next_match_slot: number | null
          status: MatchStatus
          resolution: MatchResolution | null
          court_id: string | null
          assigned_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          tournament_id: string
          category: string
          format: TournamentFormat
          round_number: number
          round_name: string
          sequence_in_round: number
          registration_id_1?: string | null
          registration_id_2?: string | null
          winner_registration_id?: string | null
          is_bye?: boolean
          next_match_id?: string | null
          next_match_slot?: number | null
          status?: MatchStatus
          resolution?: MatchResolution | null
          court_id?: string | null
          assigned_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          tournament_id?: string
          category?: string
          format?: TournamentFormat
          round_number?: number
          round_name?: string
          sequence_in_round?: number
          registration_id_1?: string | null
          registration_id_2?: string | null
          winner_registration_id?: string | null
          is_bye?: boolean
          next_match_id?: string | null
          next_match_slot?: number | null
          status?: MatchStatus
          resolution?: MatchResolution | null
          court_id?: string | null
          assigned_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "matches_tournament_id_fkey"
            columns: ["tournament_id"]
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_registration_id_1_fkey"
            columns: ["registration_id_1"]
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_registration_id_2_fkey"
            columns: ["registration_id_2"]
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_registration_id_fkey"
            columns: ["winner_registration_id"]
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_court_id_fkey"
            columns: ["court_id"]
            referencedRelation: "courts"
            referencedColumns: ["id"]
          }
        ]
      }
      courts: {
        Row: {
          id: string
          tournament_id: string
          name: string
          status: CourtStatus
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          tournament_id: string
          name: string
          status?: CourtStatus
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          tournament_id?: string
          name?: string
          status?: CourtStatus
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courts_tournament_id_fkey"
            columns: ["tournament_id"]
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          }
        ]
      }
      match_games: {
        Row: {
          id: string
          match_id: string
          game_number: number
          side1_score: number
          side2_score: number
          winner_side: number | null
          status: GameStatus
          completed_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          match_id: string
          game_number: number
          side1_score?: number
          side2_score?: number
          winner_side?: number | null
          status?: GameStatus
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          match_id?: string
          game_number?: number
          side1_score?: number
          side2_score?: number
          winner_side?: number | null
          status?: GameStatus
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_games_match_id_fkey"
            columns: ["match_id"]
            referencedRelation: "matches"
            referencedColumns: ["id"]
          }
        ]
      }
      match_points: {
        Row: {
          id: string
          match_id: string
          game_number: number
          scoring_side: number
          side1_score_after: number
          side2_score_after: number
          created_at: string
        }
        Insert: {
          id?: string
          match_id: string
          game_number: number
          scoring_side: number
          side1_score_after: number
          side2_score_after: number
          created_at?: string
        }
        Update: {
          id?: string
          match_id?: string
          game_number?: number
          scoring_side?: number
          side1_score_after?: number
          side2_score_after?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_points_match_id_fkey"
            columns: ["match_id"]
            referencedRelation: "matches"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: Record<string, never>
    Functions: {
      record_point: {
        Args: { p_match_id: string; p_side: number }
        Returns: {
          game_number: number
          side1_score: number
          side2_score: number
          game_completed: boolean
          match_completed: boolean
          winner_registration_id: string | null
        }[]
      }
      undo_last_point: {
        Args: { p_match_id: string }
        Returns: {
          game_number: number
          side1_score: number
          side2_score: number
        }[]
      }
      is_platform_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      has_tournament_role: {
        Args: { p_tournament_id: string; p_roles: AppRole[] }
        Returns: boolean
      }
    }
    Enums: {
      app_role: AppRole
      tournament_format: TournamentFormat
      tournament_status: TournamentStatus
      tournament_visibility: TournamentVisibility
      registration_status: RegistrationStatus
      registration_source: RegistrationSource
      match_status: MatchStatus
      match_resolution: MatchResolution
      game_status: GameStatus
      court_status: CourtStatus
    }
  }
}
