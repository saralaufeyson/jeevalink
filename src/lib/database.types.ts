
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_events": {
                  Row: {
                    "actor_kind": string,"actor_user_id": string | null,"business_at": string,"details": NonNullable<Json>,"event_type": string,"generation": string,"id": string,"request_id": string | null,"wall_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_kind": string,"actor_user_id"?: string | null,"business_at": string,"details"?: NonNullable<Json>,"event_type": string,"generation": string,"id"?: string,"request_id"?: string | null,"wall_at"?: string
                  }
                  Update: {
                    "actor_kind"?: string,"actor_user_id"?: string | null,"business_at"?: string,"details"?: NonNullable<Json>,"event_type"?: string,"generation"?: string,"id"?: string,"request_id"?: string | null,"wall_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_events_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "audit_events_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                },"facilities": {
                  Row: {
                    "id": string,"label": string,"lat": number,"lon": number,"osm_id": string | null,"retrieved_at": string | null,"source": string,"source_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"label": string,"lat": number,"lon": number,"osm_id"?: string | null,"retrieved_at"?: string | null,"source": string,"source_url"?: string | null
                  }
                  Update: {
                    "id"?: string,"label"?: string,"lat"?: number,"lon"?: number,"osm_id"?: string | null,"retrieved_at"?: string | null,"source"?: string,"source_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "role": string,"user_id": string
                  }
                  Update: {
                    "role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"requests": {
                  Row: {
                    "blood_group": string,"commitment_ttl_seconds": number,"component": string,"create_key": string,"created_at": string,"created_by": string,"current_wave": number,"expires_at": string,"facility_id": string,"generation": string,"id": string,"next_wave_at": string | null,"offer_ttl_seconds": number,"request_ttl_seconds": number,"response_target": number,"status": string,"units_required": number,"updated_at": string,"urgency": string,"wave_spacing_seconds": number
                  }
                  ComputedFields: never
                  Insert: {
                    "blood_group": string,"commitment_ttl_seconds"?: number,"component"?: string,"create_key": string,"created_at": string,"created_by": string,"current_wave": number,"expires_at": string,"facility_id": string,"generation": string,"id"?: string,"next_wave_at"?: string | null,"offer_ttl_seconds"?: number,"request_ttl_seconds"?: number,"response_target": number,"status": string,"units_required": number,"updated_at": string,"urgency": string,"wave_spacing_seconds"?: number
                  }
                  Update: {
                    "blood_group"?: string,"commitment_ttl_seconds"?: number,"component"?: string,"create_key"?: string,"created_at"?: string,"created_by"?: string,"current_wave"?: number,"expires_at"?: string,"facility_id"?: string,"generation"?: string,"id"?: string,"next_wave_at"?: string | null,"offer_ttl_seconds"?: number,"request_ttl_seconds"?: number,"response_target"?: number,"status"?: string,"units_required"?: number,"updated_at"?: string,"urgency"?: string,"wave_spacing_seconds"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "requests_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "requests_facility_id_fkey"
      columns: ["facility_id"]
isOneToOne: false
      referencedRelation: "facilities"
      referencedColumns: ["id"]
    }
                  ]
                },"waves": {
                  Row: {
                    "id": string,"radius_m": number,"request_id": string,"sent_at": string,"wave_index": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"radius_m": number,"request_id": string,"sent_at": string,"wave_index": number
                  }
                  Update: {
                    "id"?: string,"radius_m"?: number,"request_id"?: string,"sent_at"?: string,"wave_index"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "waves_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "advance_clock":
{ Args: { "p_expected_now": string,"p_generation": string }; Returns: string
                           },
"create_request":
{ Args: { "p_blood_group": string,"p_create_key": string,"p_facility_id": string,"p_generation": string,"p_response_target": number,"p_units": number,"p_urgency": string }; Returns: string
                           },
"get_coordinator_snapshot":
{ Args: { "p_request_id"?: string }; Returns: {
              "active_volunteers": number,"activity": Json,"blood_group": string,"collected_total": number,"created_at": string,"current_wave": number,"expires_at": string,"facility_id": string,"facility_label": string,"id": string,"next_wave_at": string,"pending_offers": number,"response_target": number,"responses": Json,"screened_passed": number,"status": string,"units_required": number,"urgency": string,"waves": Json
            }[]
                           },
"get_demo_settings":
{ Args: Record<PropertyKey, never>; Returns: {
              "business_now": string,"generation": string,"last_successful_execution_at": string,"mode": string,"stalled": boolean
            }[]
                           },
"get_my_inbox":
{ Args: Record<PropertyKey, never>; Returns: {
              "alerts": Json,"alias": string,"available": boolean,"blood_group": string,"opted_in": boolean
            }[]
                           },
"process_due_now":
{ Args: { "p_generation": string }; Returns: string
                           },
"record_collection":
{ Args: { "p_alert_id": string,"p_generation": string,"p_units": number }; Returns: number
                           },
"request_action":
{ Args: { "p_action": string,"p_generation": string,"p_request_id": string }; Returns: string
                           },
"reset_demo":
{ Args: { "p_expected_generation": string,"p_mode": string }; Returns: string
                           },
"respond":
{ Args: { "p_action": string,"p_alert_id": string,"p_generation": string }; Returns: string
                           },
"screen":
{ Args: { "p_alert_id": string,"p_generation": string,"p_result": string }; Returns: string
                           },
"set_availability":
{ Args: { "p_available": boolean,"p_generation": string,"p_opted_in": boolean }; Returns: undefined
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
  "public": {
          Enums: {
            
          }
        }
} as const
