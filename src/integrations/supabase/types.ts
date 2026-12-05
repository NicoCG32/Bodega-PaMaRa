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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_access_emails: {
        Row: {
          email: string
        }
        ComputedFields: never
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      ajustes_tienda: {
        Row: {
          id: number
          precios: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          precios?: Json | null
          updated_at?: string
        }
        Update: {
          id?: number
          precios?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      backups: {
        Row: {
          data: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          data: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          data?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bodega_config: {
        Row: {
          activa: boolean
          id: number
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          id: number
        }
        Update: {
          activa?: boolean
          id?: number
        }
        Relationships: []
      }
      bodega_operaciones: {
        Row: {
          fecha: string
          id: string
          resultado: NonNullable<Json>
          solicitud: NonNullable<Json>
          usuario: string
        }
        ComputedFields: never
        Insert: {
          fecha?: string
          id: string
          resultado: NonNullable<Json>
          solicitud: NonNullable<Json>
          usuario: string
        }
        Update: {
          fecha?: string
          id?: string
          resultado?: NonNullable<Json>
          solicitud?: NonNullable<Json>
          usuario?: string
        }
        Relationships: []
      }
      bodega_registros: {
        Row: {
          ambito: string
          clave: string
          datos: NonNullable<Json>
          eliminado: boolean
          revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ambito: string
          clave: string
          datos: NonNullable<Json>
          eliminado?: boolean
          revision: number
          updated_at?: string
        }
        Update: {
          ambito?: string
          clave?: string
          datos?: NonNullable<Json>
          eliminado?: boolean
          revision?: number
          updated_at?: string
        }
        Relationships: []
      }
      bodega_respaldos_anteriores: {
        Row: {
          datos: NonNullable<Json>
          fecha: string
          usuario: string
        }
        ComputedFields: never
        Insert: {
          datos: NonNullable<Json>
          fecha: string
          usuario: string
        }
        Update: {
          datos?: NonNullable<Json>
          fecha?: string
          usuario?: string
        }
        Relationships: []
      }
      bodega_versiones: {
        Row: {
          actor: string | null
          ambito: string
          autor: string | null
          clave: string
          datos: NonNullable<Json>
          eliminado: boolean
          fecha: string
          motivo: string
          operacion: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          ambito: string
          autor?: string | null
          clave: string
          datos: NonNullable<Json>
          eliminado?: boolean
          fecha?: string
          motivo: string
          operacion: string
          revision: number
        }
        Update: {
          actor?: string | null
          ambito?: string
          autor?: string | null
          clave?: string
          datos?: NonNullable<Json>
          eliminado?: boolean
          fecha?: string
          motivo?: string
          operacion?: string
          revision?: number
        }
        Relationships: []
      }
      ficha_stats: {
        Row: {
          codigo: string
          compartidos: number
          updated_at: string
          vistas: number
        }
        ComputedFields: never
        Insert: {
          codigo: string
          compartidos?: number
          updated_at?: string
          vistas?: number
        }
        Update: {
          codigo?: string
          compartidos?: number
          updated_at?: string
          vistas?: number
        }
        Relationships: []
      }
      productos: {
        Row: {
          codigo: string
          data: NonNullable<Json>
          en_boutique: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          data: NonNullable<Json>
          en_boutique?: boolean
          updated_at?: string
        }
        Update: {
          codigo?: string
          data?: NonNullable<Json>
          en_boutique?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      pamara_guardar_operacion: {
        Args: {
          _autor?: string
          _cambios: Json
          _motivo: string
          _solicitud: Json
          _usuario: string
        }
        Returns: Json
      }
      pamara_leer_registros: { Args: { _usuario: string }; Returns: Json }
      pamara_preparar_registro: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      pamara_resultado_operacion: {
        Args: { _solicitud: Json; _usuario: string }
        Returns: Json
      }
      registrar_ficha: {
        Args: { _codigo: string; _tipo: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin"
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
    Enums: {
      app_role: ["admin"],
    },
  },
} as const
