export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      brake_answers: {
        Row: {
          answer: string
          brake_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          brake_id: string
        }
        Update: {
          answer?: string
          brake_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brake_answers_brake_id_fkey"
            columns: ["brake_id"]
            isOneToOne: true
            referencedRelation: "brakes"
            referencedColumns: ["id"]
          },
        ]
      }
      brakes: {
        Row: {
          answered: boolean
          clue_index: number
          correct: boolean | null
          created_at: string
          id: string
          points: number
          room_id: string
          team_id: string
          trip_index: number
        }
        ComputedFields: never
        Insert: {
          answered?: boolean
          clue_index: number
          correct?: boolean | null
          created_at?: string
          id?: string
          points: number
          room_id: string
          team_id: string
          trip_index: number
        }
        Update: {
          answered?: boolean
          clue_index?: number
          correct?: boolean | null
          created_at?: string
          id?: string
          points?: number
          room_id?: string
          team_id?: string
          trip_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "brakes_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brakes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      point_cities: {
        Row: {
          country: string | null
          id: number
          lat: number
          lng: number
          name: string
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          id?: number
          lat: number
          lng: number
          name: string
        }
        Update: {
          country?: string | null
          id?: number
          lat?: number
          lng?: number
          name?: string
        }
        Relationships: []
      }
      point_guess_raw: {
        Row: {
          guess_id: string
          heading: number
        }
        ComputedFields: never
        Insert: {
          guess_id: string
          heading: number
        }
        Update: {
          guess_id?: string
          heading?: number
        }
        Relationships: [
          {
            foreignKeyName: "point_guess_raw_guess_id_fkey"
            columns: ["guess_id"]
            isOneToOne: true
            referencedRelation: "point_guesses"
            referencedColumns: ["id"]
          },
        ]
      }
      point_guesses: {
        Row: {
          created_at: string
          error_deg: number | null
          heading: number | null
          id: string
          points: number
          room_id: string
          round_index: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_deg?: number | null
          heading?: number | null
          id?: string
          points?: number
          room_id: string
          round_index: number
          team_id: string
        }
        Update: {
          created_at?: string
          error_deg?: number | null
          heading?: number | null
          id?: string
          points?: number
          room_id?: string
          round_index?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_guesses_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "point_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_guesses_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "point_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      point_room_secrets: {
        Row: {
          host_secret: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          host_secret?: string
          room_id: string
        }
        Update: {
          host_secret?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_room_secrets_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: true
            referencedRelation: "point_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      point_rooms: {
        Row: {
          city_country: string | null
          city_lat: number | null
          city_lng: number | null
          city_name: string | null
          city_order: number[]
          code: string
          created_at: string
          distance_km: number | null
          id: string
          origin_lat: number
          origin_lng: number
          origin_name: string
          phase: string
          round_count: number
          round_ends_at: string | null
          round_index: number
          round_seconds: number
        }
        ComputedFields: never
        Insert: {
          city_country?: string | null
          city_lat?: number | null
          city_lng?: number | null
          city_name?: string | null
          city_order?: number[]
          code: string
          created_at?: string
          distance_km?: number | null
          id?: string
          origin_lat?: number
          origin_lng?: number
          origin_name?: string
          phase?: string
          round_count?: number
          round_ends_at?: string | null
          round_index?: number
          round_seconds?: number
        }
        Update: {
          city_country?: string | null
          city_lat?: number | null
          city_lng?: number | null
          city_name?: string | null
          city_order?: number[]
          code?: string
          created_at?: string
          distance_km?: number | null
          id?: string
          origin_lat?: number
          origin_lng?: number
          origin_name?: string
          phase?: string
          round_count?: number
          round_ends_at?: string | null
          round_index?: number
          round_seconds?: number
        }
        Relationships: []
      }
      point_team_tokens: {
        Row: {
          team_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          team_id: string
          token?: string
        }
        Update: {
          team_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_team_tokens_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "point_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      point_teams: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          color: string
          created_at?: string
          id?: string
          name: string
          room_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_teams_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "point_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          accept: string[]
          clues: string[]
          destination: string
          id: number
          lat: number | null
          lng: number | null
          setup_index: number
          setup_room_id: string | null
        }
        ComputedFields: never
        Insert: {
          accept?: string[]
          clues: string[]
          destination: string
          id?: number
          lat?: number | null
          lng?: number | null
          setup_index?: number
          setup_room_id?: string | null
        }
        Update: {
          accept?: string[]
          clues?: string[]
          destination?: string
          id?: number
          lat?: number | null
          lng?: number | null
          setup_index?: number
          setup_room_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_setup_room_id_fkey"
            columns: ["setup_room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_point_guesses: {
        Row: {
          created_at: string
          error_deg: number | null
          heading: number | null
          id: string
          points: number | null
          room_id: string
          team_id: string
          trip_index: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_deg?: number | null
          heading?: number | null
          id?: string
          points?: number | null
          room_id: string
          team_id: string
          trip_index: number
        }
        Update: {
          created_at?: string
          error_deg?: number | null
          heading?: number | null
          id?: string
          points?: number | null
          room_id?: string
          team_id?: string
          trip_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "quiz_point_guesses_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_point_guesses_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_point_raw: {
        Row: {
          guess_id: string
          heading: number
        }
        ComputedFields: never
        Insert: {
          guess_id: string
          heading: number
        }
        Update: {
          guess_id?: string
          heading?: number
        }
        Relationships: [
          {
            foreignKeyName: "quiz_point_raw_guess_id_fkey"
            columns: ["guess_id"]
            isOneToOne: true
            referencedRelation: "quiz_point_guesses"
            referencedColumns: ["id"]
          },
        ]
      }
      room_secrets: {
        Row: {
          host_secret: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          host_secret?: string
          room_id: string
        }
        Update: {
          host_secret?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_secrets_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: true
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          clue_ends_at: string | null
          clue_index: number
          clue_seconds: number
          code: string
          created_at: string
          id: string
          joins_open: boolean
          last_brake: NonNullable<Json>
          origin_known: boolean
          origin_lat: number
          origin_lng: number
          origin_name: string
          paused_remaining_ms: number | null
          phase: string
          point_enabled: boolean
          point_ends_at: string | null
          point_from_lat: number | null
          point_from_lng: number | null
          point_from_name: string | null
          point_to_lat: number | null
          point_to_lng: number | null
          point_to_name: string | null
          trip_count: number
          trip_index: number
          trip_order: number[]
        }
        ComputedFields: never
        Insert: {
          clue_ends_at?: string | null
          clue_index?: number
          clue_seconds?: number
          code: string
          created_at?: string
          id?: string
          joins_open?: boolean
          last_brake?: NonNullable<Json>
          origin_known?: boolean
          origin_lat?: number
          origin_lng?: number
          origin_name?: string
          paused_remaining_ms?: number | null
          phase?: string
          point_enabled?: boolean
          point_ends_at?: string | null
          point_from_lat?: number | null
          point_from_lng?: number | null
          point_from_name?: string | null
          point_to_lat?: number | null
          point_to_lng?: number | null
          point_to_name?: string | null
          trip_count?: number
          trip_index?: number
          trip_order?: number[]
        }
        Update: {
          clue_ends_at?: string | null
          clue_index?: number
          clue_seconds?: number
          code?: string
          created_at?: string
          id?: string
          joins_open?: boolean
          last_brake?: NonNullable<Json>
          origin_known?: boolean
          origin_lat?: number
          origin_lng?: number
          origin_name?: string
          paused_remaining_ms?: number | null
          phase?: string
          point_enabled?: boolean
          point_ends_at?: string | null
          point_from_lat?: number | null
          point_from_lng?: number | null
          point_from_name?: string | null
          point_to_lat?: number | null
          point_to_lng?: number | null
          point_to_name?: string | null
          trip_count?: number
          trip_index?: number
          trip_order?: number[]
        }
        Relationships: []
      }
      team_tokens: {
        Row: {
          team_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          team_id: string
          token?: string
        }
        Update: {
          team_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_tokens_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          room_id: string
        }
        ComputedFields: never
        Insert: {
          color: string
          created_at?: string
          id?: string
          name: string
          room_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      answer: { Args: { p_text: string; p_token: string }; Returns: undefined }
      arrive: { Args: { p_secret: string }; Returns: undefined }
      brake: { Args: { p_token: string }; Returns: number }
      check_host: {
        Args: { p_code: string; p_secret: string }
        Returns: boolean
      }
      create_room: { Args: Record<PropertyKey, never>; Returns: Json }
      get_answers: {
        Args: { p_code: string }
        Returns: {
          answer: string
          brake_id: string
        }[]
      }
      get_trip: { Args: { p_code: string }; Returns: Json }
      join_room: { Args: { p_code: string; p_name: string }; Returns: Json }
      my_team: { Args: { p_token: string }; Returns: Json }
      nb_bank_rounds: {
        Args: { p_count: number; p_exclude?: string[]; p_secret: string }
        Returns: Json
      }
      nb_city_coords: {
        Args: { p_name: string }
        Returns: Record<string, unknown>
      }
      nb_get_setup: { Args: { p_secret: string }; Returns: Json }
      nb_host_room: {
        Args: { p_secret: string }
        Returns: {
          clue_ends_at: string | null
          clue_index: number
          clue_seconds: number
          code: string
          created_at: string
          id: string
          joins_open: boolean
          last_brake: NonNullable<Json>
          origin_known: boolean
          origin_lat: number
          origin_lng: number
          origin_name: string
          paused_remaining_ms: number | null
          phase: string
          point_enabled: boolean
          point_ends_at: string | null
          point_from_lat: number | null
          point_from_lng: number | null
          point_from_name: string | null
          point_to_lat: number | null
          point_to_lng: number | null
          point_to_name: string | null
          trip_count: number
          trip_index: number
          trip_order: number[]
        }
        SetofOptions: {
          from: "*"
          to: "rooms"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      nb_is_correct: {
        Args: { accepts: string[]; ans: string }
        Returns: boolean
      }
      nb_nearest_video: {
        Args: { p_lat: number; p_lng: number }
        Returns: string
      }
      nb_norm: { Args: { t: string }; Returns: string }
      nb_origin_cities: { Args: Record<PropertyKey, never>; Returns: string[] }
      nb_point_guess: {
        Args: { p_heading: number; p_token: string }
        Returns: undefined
      }
      nb_point_reveal: { Args: { p_secret: string }; Returns: undefined }
      nb_point_start: { Args: { p_secret: string }; Returns: undefined }
      nb_region: { Args: { p_lat: number; p_lng: number }; Returns: string }
      nb_save_setup: {
        Args: {
          p_city: string
          p_clues: string[]
          p_open?: boolean
          p_rounds: number
          p_seconds: number
          p_secret: string
        }
        Returns: undefined
      }
      nb_save_setup_rounds: {
        Args: {
          p_open?: boolean
          p_rounds: number
          p_rounds_data: Json
          p_seconds: number
          p_secret: string
        }
        Returns: undefined
      }
      nb_set_origin: {
        Args: { p_enabled: boolean; p_name: string; p_secret: string }
        Returns: Json
      }
      nb_trip_region: {
        Args: { p_code: string; p_secret: string }
        Returns: string
      }
      nb_trip_video: {
        Args: { p_code: string; p_secret: string }
        Returns: string
      }
      new_game: { Args: { p_secret: string }; Returns: undefined }
      next_clue: {
        Args: { p_from: number; p_secret: string }
        Returns: undefined
      }
      next_trip: { Args: { p_secret: string }; Returns: undefined }
      pause_game: { Args: { p_secret: string }; Returns: undefined }
      pt_angle_diff: { Args: { a: number; b: number }; Returns: number }
      pt_bearing: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      pt_begin_round: {
        Args: { p_idx: number; p_room: string }
        Returns: undefined
      }
      pt_check_host: {
        Args: { p_code: string; p_secret: string }
        Returns: boolean
      }
      pt_create_room: { Args: Record<PropertyKey, never>; Returns: Json }
      pt_guess: {
        Args: { p_heading: number; p_token: string }
        Returns: undefined
      }
      pt_host_room: {
        Args: { p_secret: string }
        Returns: {
          city_country: string | null
          city_lat: number | null
          city_lng: number | null
          city_name: string | null
          city_order: number[]
          code: string
          created_at: string
          distance_km: number | null
          id: string
          origin_lat: number
          origin_lng: number
          origin_name: string
          phase: string
          round_count: number
          round_ends_at: string | null
          round_index: number
          round_seconds: number
        }
        SetofOptions: {
          from: "*"
          to: "point_rooms"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pt_join: { Args: { p_code: string; p_name: string }; Returns: Json }
      pt_my_team: { Args: { p_token: string }; Returns: Json }
      pt_new_game: { Args: { p_secret: string }; Returns: undefined }
      pt_next: { Args: { p_secret: string }; Returns: undefined }
      pt_points: { Args: { err: number }; Returns: number }
      pt_remove_team: {
        Args: { p_secret: string; p_team: string }
        Returns: undefined
      }
      pt_reveal: { Args: { p_secret: string }; Returns: undefined }
      pt_settings: {
        Args: { p_rounds: number; p_seconds: number; p_secret: string }
        Returns: undefined
      }
      pt_start: { Args: { p_secret: string }; Returns: undefined }
      remove_team: {
        Args: { p_secret: string; p_team: string }
        Returns: undefined
      }
      resume_game: { Args: { p_secret: string }; Returns: undefined }
      set_settings: {
        Args: { p_seconds: number; p_secret: string; p_trips: number }
        Returns: undefined
      }
      show_scores: { Args: { p_secret: string }; Returns: undefined }
      start_game: { Args: { p_secret: string }; Returns: undefined }
      toggle_correct: {
        Args: { p_brake: string; p_secret: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
