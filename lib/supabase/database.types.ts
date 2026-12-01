
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_events": {
                  Row: {
                    "action": string,"actor_id": string | null,"details": NonNullable<Json>,"entity_id": string | null,"entity_type": string,"id": number,"ip_address": unknown,"occurred_at": string,"prev_hash": string | null,"row_hash": string | null,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type": string,"id"?: never,"ip_address"?: unknown,"occurred_at"?: string,"prev_hash"?: string | null,"row_hash"?: string | null,"user_agent"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"ip_address"?: unknown,"occurred_at"?: string,"prev_hash"?: string | null,"row_hash"?: string | null,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_memberships": {
                  Row: {
                    "added_at": string,"added_by": string | null,"group_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"added_by"?: string | null,"group_id": string,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"added_by"?: string | null,"group_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_memberships_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_memberships_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"is_active": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "groups_created_by_fk"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"access_level": Database["public"]['Enums']["access_level"],"auth_user_id": string | null,"email": string,"employee_number": string | null,"expires_at": string,"full_name": string,"group_ids": (string)[],"id": string,"invited_at": string,"invited_by": string | null,"job_title": string | null,"last_sent_at": string,"oversight_scope": Database["public"]['Enums']["oversight_scope"] | null,"revoked_at": string | null,"revoked_by": string | null,"scope_group_ids": (string)[],"send_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"access_level"?: Database["public"]['Enums']["access_level"],"auth_user_id"?: string | null,"email": string,"employee_number"?: string | null,"expires_at"?: string,"full_name": string,"group_ids"?: (string)[],"id"?: string,"invited_at"?: string,"invited_by"?: string | null,"job_title"?: string | null,"last_sent_at"?: string,"oversight_scope"?: Database["public"]['Enums']["oversight_scope"] | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"scope_group_ids"?: (string)[],"send_count"?: number
                  }
                  Update: {
                    "accepted_at"?: string | null,"access_level"?: Database["public"]['Enums']["access_level"],"auth_user_id"?: string | null,"email"?: string,"employee_number"?: string | null,"expires_at"?: string,"full_name"?: string,"group_ids"?: (string)[],"id"?: string,"invited_at"?: string,"invited_by"?: string | null,"job_title"?: string | null,"last_sent_at"?: string,"oversight_scope"?: Database["public"]['Enums']["oversight_scope"] | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"scope_group_ids"?: (string)[],"send_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_scope_groups": {
                  Row: {
                    "added_at": string,"added_by": string | null,"group_id": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"added_by"?: string | null,"group_id": string,"profile_id": string
                  }
                  Update: {
                    "added_at"?: string,"added_by"?: string | null,"group_id"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_scope_groups_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_scope_groups_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_scope_groups_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "access_level": Database["public"]['Enums']["access_level"],"activated_at": string | null,"created_at": string,"deactivated_at": string | null,"deactivated_by": string | null,"deactivation_reason": string | null,"email": string,"employee_number": string | null,"full_name": string,"hired_on": string | null,"id": string,"job_title": string | null,"oversight_scope": Database["public"]['Enums']["oversight_scope"] | null,"status": Database["public"]['Enums']["employee_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_level"?: Database["public"]['Enums']["access_level"],"activated_at"?: string | null,"created_at"?: string,"deactivated_at"?: string | null,"deactivated_by"?: string | null,"deactivation_reason"?: string | null,"email": string,"employee_number"?: string | null,"full_name": string,"hired_on"?: string | null,"id": string,"job_title"?: string | null,"oversight_scope"?: Database["public"]['Enums']["oversight_scope"] | null,"status"?: Database["public"]['Enums']["employee_status"],"updated_at"?: string
                  }
                  Update: {
                    "access_level"?: Database["public"]['Enums']["access_level"],"activated_at"?: string | null,"created_at"?: string,"deactivated_at"?: string | null,"deactivated_by"?: string | null,"deactivation_reason"?: string | null,"email"?: string,"employee_number"?: string | null,"full_name"?: string,"hired_on"?: string | null,"id"?: string,"job_title"?: string | null,"oversight_scope"?: Database["public"]['Enums']["oversight_scope"] | null,"status"?: Database["public"]['Enums']["employee_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_deactivated_by_fkey"
      columns: ["deactivated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_deactivate_user":
{ Args: { "p_reason": string,"p_user_id": string }; Returns: undefined
                           },
"admin_extend_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"admin_reactivate_user":
{ Args: { "p_user_id": string }; Returns: Database["public"]['Enums']["employee_status"]
                           },
"admin_revoke_invitation":
{ Args: { "p_invitation_id": string }; Returns: string
                           },
"admin_set_access":
{ Args: { "p_access_level": Database["public"]['Enums']["access_level"],"p_scope": Database["public"]['Enums']["oversight_scope"],"p_scope_group_ids"?: (string)[],"p_user_id": string }; Returns: undefined
                           },
"admin_set_group_members":
{ Args: { "p_group_id": string,"p_user_ids": (string)[] }; Returns: undefined
                           },
"admin_set_memberships":
{ Args: { "p_group_ids": (string)[],"p_user_id": string }; Returns: undefined
                           },
"bootstrap_admin_invitation":
{ Args: { "p_email": string,"p_full_name": string }; Returns: string
                           },
"can_manage_content":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_oversee":
{ Args: { "target": string }; Returns: boolean
                           },
"can_view_reports":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"complete_onboarding":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["employee_status"]
                           },
"has_live_mfa_session":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_active":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_access_level":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["access_level"]
                           },
"my_group_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"revoke_user_sessions":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"write_audit":
{ Args: { "p_action": string,"p_details"?: Json,"p_entity_id": string,"p_entity_type": string }; Returns: undefined
                           }
          }
          Enums: {
            "access_level": "admin"|"manager"|"support"|"user","employee_status": "invited"|"active"|"deactivated","oversight_scope": "global"|"groups"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "access_level": ["admin", "manager", "support", "user"],"employee_status": ["invited", "active", "deactivated"],"oversight_scope": ["global", "groups"]
          }
        }
} as const
