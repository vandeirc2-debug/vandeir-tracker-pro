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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      bankrolls: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      bet_ingestions: {
        Row: {
          bet_id: string
          created_at: string
          id: string
          image_sha256: string | null
          source: string
          user_id: string
        }
        Insert: {
          bet_id: string
          created_at?: string
          id?: string
          image_sha256?: string | null
          source: string
          user_id: string
        }
        Update: {
          bet_id?: string
          created_at?: string
          id?: string
          image_sha256?: string | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bet_ingestions_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
        ]
      }
      bets: {
        Row: {
          bankroll_id: string | null
          bet_date: string
          bookmaker_id: string | null
          boost_amount: number | null
          boost_label: string | null
          boost_percent: number | null
          competition: string | null
          created_at: string
          entry: string
          id: string
          market: string | null
          notes: string | null
          odd: number
          odd_base: number | null
          potential_return: number | null
          profit: number
          source: string
          sport_id: string | null
          stake: number
          status: Database["public"]["Enums"]["bet_status"]
          telegram_file_unique_id: string | null
          tipster_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          bankroll_id?: string | null
          bet_date?: string
          bookmaker_id?: string | null
          boost_amount?: number | null
          boost_label?: string | null
          boost_percent?: number | null
          competition?: string | null
          created_at?: string
          entry: string
          id?: string
          market?: string | null
          notes?: string | null
          odd?: number
          odd_base?: number | null
          potential_return?: number | null
          profit?: number
          source?: string
          sport_id?: string | null
          stake?: number
          status?: Database["public"]["Enums"]["bet_status"]
          telegram_file_unique_id?: string | null
          tipster_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bankroll_id?: string | null
          bet_date?: string
          bookmaker_id?: string | null
          boost_amount?: number | null
          boost_label?: string | null
          boost_percent?: number | null
          competition?: string | null
          created_at?: string
          entry?: string
          id?: string
          market?: string | null
          notes?: string | null
          odd?: number
          odd_base?: number | null
          potential_return?: number | null
          profit?: number
          source?: string
          sport_id?: string | null
          stake?: number
          status?: Database["public"]["Enums"]["bet_status"]
          telegram_file_unique_id?: string | null
          tipster_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bets_bankroll_id_fkey"
            columns: ["bankroll_id"]
            isOneToOne: false
            referencedRelation: "bankrolls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_bookmaker_id_fkey"
            columns: ["bookmaker_id"]
            isOneToOne: false
            referencedRelation: "bookmakers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_tipster_id_fkey"
            columns: ["tipster_id"]
            isOneToOne: false
            referencedRelation: "tipsters"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmaker_aliases: {
        Row: {
          alias: string
          alias_key: string | null
          bookmaker_id: string
          created_at: string
          id: string
          kind: string
          user_id: string
        }
        Insert: {
          alias: string
          alias_key?: string | null
          bookmaker_id: string
          created_at?: string
          id?: string
          kind?: string
          user_id: string
        }
        Update: {
          alias?: string
          alias_key?: string | null
          bookmaker_id?: string
          created_at?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmaker_aliases_bookmaker_id_fkey"
            columns: ["bookmaker_id"]
            isOneToOne: false
            referencedRelation: "bookmakers"
            referencedColumns: ["id"]
          },
        ]
      }
      bookmakers: {
        Row: {
          created_at: string
          id: string
          name: string
          name_key: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          name_key?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          name_key?: string | null
          user_id?: string
        }
        Relationships: []
      }
      extension_bet_drafts: {
        Row: {
          bet_id: string | null
          created_at: string
          expires_at: string
          id: string
          image_sha256: string
          payload: Json
          status: string
          user_id: string
        }
        Insert: {
          bet_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          image_sha256: string
          payload?: Json
          status?: string
          user_id: string
        }
        Update: {
          bet_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          image_sha256?: string
          payload?: Json
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "extension_bet_drafts_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
        ]
      }
      extension_pairing_codes: {
        Row: {
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      extension_sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          label: string | null
          revoked_at: string | null
          token_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          label?: string | null
          revoked_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          label?: string | null
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      financial_transactions: {
        Row: {
          amount: number
          bookmaker_id: string
          created_at: string
          description: string | null
          id: string
          kind: Database["public"]["Enums"]["financial_transaction_kind"]
          transaction_date: string
          user_id: string
        }
        Insert: {
          amount: number
          bookmaker_id: string
          created_at?: string
          description?: string | null
          id?: string
          kind: Database["public"]["Enums"]["financial_transaction_kind"]
          transaction_date?: string
          user_id: string
        }
        Update: {
          amount?: number
          bookmaker_id?: string
          created_at?: string
          description?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["financial_transaction_kind"]
          transaction_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_transactions_bookmaker_id_fkey"
            columns: ["bookmaker_id"]
            isOneToOne: false
            referencedRelation: "bookmakers"
            referencedColumns: ["id"]
          },
        ]
      }
      merge_audit: {
        Row: {
          bets_moved: number
          created_at: string
          entity: string
          id: string
          source_id: string
          source_name: string
          target_id: string
          target_name: string
          user_id: string
        }
        Insert: {
          bets_moved?: number
          created_at?: string
          entity: string
          id?: string
          source_id: string
          source_name: string
          target_id: string
          target_name: string
          user_id: string
        }
        Update: {
          bets_moved?: number
          created_at?: string
          entity?: string
          id?: string
          source_id?: string
          source_name?: string
          target_id?: string
          target_name?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          currency: string
          display_name: string | null
          id: string
          initial_bankroll: number
          unit_value: number
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          currency?: string
          display_name?: string | null
          id: string
          initial_bankroll?: number
          unit_value?: number
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          currency?: string
          display_name?: string | null
          id?: string
          initial_bankroll?: number
          unit_value?: number
          updated_at?: string
        }
        Relationships: []
      }
      sports: {
        Row: {
          created_at: string
          id: string
          name: string
          name_key: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          name_key?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          name_key?: string | null
          user_id?: string
        }
        Relationships: []
      }
      telegram_drafts: {
        Row: {
          bet_id: string | null
          chat_id: number
          confidence: number | null
          created_at: string
          file_id: string | null
          file_unique_id: string | null
          id: string
          job_id: string | null
          message_id: number | null
          payload: Json
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          bet_id?: string | null
          chat_id: number
          confidence?: number | null
          created_at?: string
          file_id?: string | null
          file_unique_id?: string | null
          id?: string
          job_id?: string | null
          message_id?: number | null
          payload?: Json
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bet_id?: string | null
          chat_id?: number
          confidence?: number | null
          created_at?: string
          file_id?: string | null
          file_unique_id?: string | null
          id?: string
          job_id?: string | null
          message_id?: number | null
          payload?: Json
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_drafts_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_drafts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "telegram_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_jobs: {
        Row: {
          attempts: number
          bet_id: string | null
          caption: string | null
          chat_id: number
          created_at: string
          error: string | null
          file_id: string | null
          file_unique_id: string | null
          id: string
          status: string
          update_id: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          attempts?: number
          bet_id?: string | null
          caption?: string | null
          chat_id: number
          created_at?: string
          error?: string | null
          file_id?: string | null
          file_unique_id?: string | null
          id?: string
          status?: string
          update_id?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          bet_id?: string | null
          caption?: string | null
          chat_id?: number
          created_at?: string
          error?: string | null
          file_id?: string | null
          file_unique_id?: string | null
          id?: string
          status?: string
          update_id?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_jobs_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_links: {
        Row: {
          chat_id: number | null
          code: string
          created_at: string
          expires_at: string | null
          id: string
          linked_at: string | null
          user_id: string
        }
        Insert: {
          chat_id?: number | null
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          linked_at?: string | null
          user_id: string
        }
        Update: {
          chat_id?: number | null
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          linked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      telegram_prefs: {
        Row: {
          alerts_muted_until: string | null
          created_at: string
          daily_summary_hour: number
          detect_bookmaker_from_image: boolean
          last_bankroll_id: string | null
          last_bookmaker_id: string | null
          last_pending_alert_at: string | null
          last_summary_date: string | null
          last_tipster_id: string | null
          max_daily_loss: number
          max_house_exposure: number
          max_open_bets: number
          max_red_streak: number
          max_stake: number
          pending_alert_hours: number
          require_confirmation: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          alerts_muted_until?: string | null
          created_at?: string
          daily_summary_hour?: number
          detect_bookmaker_from_image?: boolean
          last_bankroll_id?: string | null
          last_bookmaker_id?: string | null
          last_pending_alert_at?: string | null
          last_summary_date?: string | null
          last_tipster_id?: string | null
          max_daily_loss?: number
          max_house_exposure?: number
          max_open_bets?: number
          max_red_streak?: number
          max_stake?: number
          pending_alert_hours?: number
          require_confirmation?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          alerts_muted_until?: string | null
          created_at?: string
          daily_summary_hour?: number
          detect_bookmaker_from_image?: boolean
          last_bankroll_id?: string | null
          last_bookmaker_id?: string | null
          last_pending_alert_at?: string | null
          last_summary_date?: string | null
          last_tipster_id?: string | null
          max_daily_loss?: number
          max_house_exposure?: number
          max_open_bets?: number
          max_red_streak?: number
          max_stake?: number
          pending_alert_hours?: number
          require_confirmation?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_prefs_last_bankroll_id_fkey"
            columns: ["last_bankroll_id"]
            isOneToOne: false
            referencedRelation: "bankrolls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_prefs_last_bookmaker_id_fkey"
            columns: ["last_bookmaker_id"]
            isOneToOne: false
            referencedRelation: "bookmakers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_prefs_last_tipster_id_fkey"
            columns: ["last_tipster_id"]
            isOneToOne: false
            referencedRelation: "tipsters"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_sessions: {
        Row: {
          bet_id: string | null
          chat_id: number
          created_at: string
          draft_id: string | null
          field: string | null
          mode: string
          updated_at: string
          user_id: string
        }
        Insert: {
          bet_id?: string | null
          chat_id: number
          created_at?: string
          draft_id?: string | null
          field?: string | null
          mode: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bet_id?: string | null
          chat_id?: number
          created_at?: string
          draft_id?: string | null
          field?: string | null
          mode?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_sessions_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_sessions_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "telegram_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_updates: {
        Row: {
          created_at: string
          update_id: number
        }
        Insert: {
          created_at?: string
          update_id: number
        }
        Update: {
          created_at?: string
          update_id?: number
        }
        Relationships: []
      }
      tipsters: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          name_key: string | null
          notes: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          name_key?: string | null
          notes?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          name_key?: string | null
          notes?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_extension_pairing_code: {
        Args: { _code_hash: string }
        Returns: string
      }
      merge_lookup_entity: {
        Args: { _entity: string; _source: string; _target: string }
        Returns: number
      }
      normalize_name: { Args: { _name: string }; Returns: string }
    }
    Enums: {
      bet_status:
        | "pendente"
        | "green"
        | "meio_green"
        | "red"
        | "meio_red"
        | "anulada"
        | "cashout"
      financial_transaction_kind: "deposito" | "saque" | "ajuste"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      bet_status: [
        "pendente",
        "green",
        "meio_green",
        "red",
        "meio_red",
        "anulada",
        "cashout",
      ],
      financial_transaction_kind: ["deposito", "saque", "ajuste"],
    },
  },
} as const
