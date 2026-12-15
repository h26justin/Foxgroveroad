// Generated from the live Supabase schema. Regenerate after migrations:
//   npx supabase gen types typescript --project-id <ref> > lib/supabase/database.types.ts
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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          payload: NonNullable<Json>
          target_id: string | null
          target_kind: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          target_id?: string | null
          target_kind?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          target_id?: string | null
          target_kind?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_dismissals: {
        Row: {
          announcement_id: string
          dismissed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          dismissed_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          dismissed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_dismissals_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_dismissals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string
          dismissible: boolean
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by: string
          dismissible?: boolean
          id?: string
          is_active?: boolean
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          dismissible?: boolean
          id?: string
          is_active?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          caption: string | null
          created_at: string
          created_by: string | null
          entity_id: string
          id: string
          kind: string
          mime_type: string
          size_bytes: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          created_by?: string | null
          entity_id: string
          id?: string
          kind: string
          mime_type: string
          size_bytes: number
          storage_path: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          created_by?: string | null
          entity_id?: string
          id?: string
          kind?: string
          mime_type?: string
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      beds: {
        Row: {
          bed_type: Database["public"]["Enums"]["bed_type"]
          created_at: string
          height: number
          id: string
          name: string
          pos_x: number
          pos_y: number
          room_id: string
          width: number
        }
        ComputedFields: never
        Insert: {
          bed_type: Database["public"]["Enums"]["bed_type"]
          created_at?: string
          height?: number
          id?: string
          name: string
          pos_x?: number
          pos_y?: number
          room_id: string
          width?: number
        }
        Update: {
          bed_type?: Database["public"]["Enums"]["bed_type"]
          created_at?: string
          height?: number
          id?: string
          name?: string
          pos_x?: number
          pos_y?: number
          room_id?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "beds_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      bin_calendar_cache: {
        Row: {
          error: string | null
          events: NonNullable<Json>
          fetched_at: string
          id: string
          source_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          events?: NonNullable<Json>
          fetched_at?: string
          id?: string
          source_url?: string | null
          updated_at?: string
        }
        Update: {
          error?: string | null
          events?: NonNullable<Json>
          fetched_at?: string
          id?: string
          source_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      booking_request_children: {
        Row: {
          age_band: string
          created_at: string
          id: string
          position: number
          request_id: string
          sleep_arrangement: string
        }
        ComputedFields: never
        Insert: {
          age_band: string
          created_at?: string
          id?: string
          position?: number
          request_id: string
          sleep_arrangement: string
        }
        Update: {
          age_band?: string
          created_at?: string
          id?: string
          position?: number
          request_id?: string
          sleep_arrangement?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_request_children_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_request_guests: {
        Row: {
          created_at: string
          guest_id: string
          id: string
          position: number
          request_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest_id: string
          id?: string
          position?: number
          request_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          id?: string
          position?: number
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_request_guests_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_request_guests_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_requests: {
        Row: {
          admin_notes: string | null
          adults: number
          adults_sharing: boolean
          arrival_token: string | null
          check_in: string
          check_out: string
          children: number
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          notes: string | null
          requested_by: string
          status: Database["public"]["Enums"]["booking_request_status"]
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          adults?: number
          adults_sharing?: boolean
          arrival_token?: string | null
          check_in: string
          check_out: string
          children?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          notes?: string | null
          requested_by: string
          status?: Database["public"]["Enums"]["booking_request_status"]
        }
        Update: {
          admin_notes?: string | null
          adults?: number
          adults_sharing?: boolean
          arrival_token?: string | null
          check_in?: string
          check_out?: string
          children?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          notes?: string | null
          requested_by?: string
          status?: Database["public"]["Enums"]["booking_request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          bed_id: string | null
          check_in: string
          check_out: string
          created_at: string
          guest_id: string | null
          guest_name: string
          id: string
          notes: string | null
          request_id: string | null
          requested_by: string | null
          status: Database["public"]["Enums"]["booking_status"]
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          bed_id?: string | null
          check_in: string
          check_out: string
          created_at?: string
          guest_id?: string | null
          guest_name: string
          id?: string
          notes?: string | null
          request_id?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          bed_id?: string | null
          check_in?: string
          check_out?: string
          created_at?: string
          guest_id?: string | null
          guest_name?: string
          id?: string
          notes?: string | null
          request_id?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
        }
        Relationships: [
          {
            foreignKeyName: "bookings_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_bed_id_fkey"
            columns: ["bed_id"]
            isOneToOne: false
            referencedRelation: "beds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaner_hour_logs: {
        Row: {
          cleaner_id: string
          date: string
          hours: number
          id: string
          logged_at: string
          logged_by: string | null
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          cleaner_id: string
          date: string
          hours: number
          id?: string
          logged_at?: string
          logged_by?: string | null
          notes?: string | null
        }
        Update: {
          cleaner_id?: string
          date?: string
          hours?: number
          id?: string
          logged_at?: string
          logged_by?: string | null
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cleaner_hour_logs_cleaner_id_fkey"
            columns: ["cleaner_id"]
            isOneToOne: false
            referencedRelation: "cleaners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaner_hour_logs_logged_by_fkey"
            columns: ["logged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaner_hours: {
        Row: {
          id: string
          linda_bonus_per_sam_hour_at_submit: number
          linda_hourly_at_submit: number
          linda_hours: number
          notes: string | null
          sam_hourly_at_submit: number
          sam_hours: number
          submitted_at: string
          submitted_by: string | null
          updated_at: string
          week_start_date: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          linda_bonus_per_sam_hour_at_submit: number
          linda_hourly_at_submit: number
          linda_hours?: number
          notes?: string | null
          sam_hourly_at_submit: number
          sam_hours?: number
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
          week_start_date: string
        }
        Update: {
          id?: string
          linda_bonus_per_sam_hour_at_submit?: number
          linda_hourly_at_submit?: number
          linda_hours?: number
          notes?: string | null
          sam_hourly_at_submit?: number
          sam_hours?: number
          submitted_at?: string
          submitted_by?: string | null
          updated_at?: string
          week_start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaner_hours_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaner_pay_rates: {
        Row: {
          id: string
          linda_bonus_per_sam_hour: number
          linda_hourly: number
          sam_hourly: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          linda_bonus_per_sam_hour?: number
          linda_hourly?: number
          sam_hourly?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          linda_bonus_per_sam_hour?: number
          linda_hourly?: number
          sam_hourly?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cleaner_pay_rates_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaner_shifts: {
        Row: {
          cleaner_id: string
          created_at: string
          end_time: string | null
          id: string
          notes: string | null
          shift_date: string
          start_time: string | null
        }
        ComputedFields: never
        Insert: {
          cleaner_id: string
          created_at?: string
          end_time?: string | null
          id?: string
          notes?: string | null
          shift_date: string
          start_time?: string | null
        }
        Update: {
          cleaner_id?: string
          created_at?: string
          end_time?: string | null
          id?: string
          notes?: string | null
          shift_date?: string
          start_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cleaner_shifts_cleaner_id_fkey"
            columns: ["cleaner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaners: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          profile_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cleaners_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_pinned: boolean
          kind: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_pinned?: boolean
          kind: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_pinned?: boolean
          kind?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount_pence: number
          booking_request_id: string | null
          category: string
          created_at: string
          created_by: string | null
          currency: string
          date: string
          description: string
          id: string
          paid_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          booking_request_id?: string | null
          category: string
          created_at?: string
          created_by?: string | null
          currency?: string
          date: string
          description: string
          id?: string
          paid_by?: string | null
        }
        Update: {
          amount_pence?: number
          booking_request_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          date?: string
          description?: string
          id?: string
          paid_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_booking_request_id_fkey"
            columns: ["booking_request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          enabled: boolean
          name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feature_flags_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guests: {
        Row: {
          allergies: string | null
          created_at: string
          created_by: string | null
          dietary_notes: string | null
          full_name: string
          general_notes: string | null
          id: string
          linked_profile_id: string | null
          room_preference: string | null
          things_they_bring: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          created_at?: string
          created_by?: string | null
          dietary_notes?: string | null
          full_name: string
          general_notes?: string | null
          id?: string
          linked_profile_id?: string | null
          room_preference?: string | null
          things_they_bring?: string | null
          updated_at?: string
        }
        Update: {
          allergies?: string | null
          created_at?: string
          created_by?: string | null
          dietary_notes?: string | null
          full_name?: string
          general_notes?: string | null
          id?: string
          linked_profile_id?: string | null
          room_preference?: string | null
          things_they_bring?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guests_linked_profile_id_fkey"
            columns: ["linked_profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      heating_commands: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          kind: string
          minutes: number | null
          requested_by: string | null
          result: string | null
          sent_at: string | null
          status: string
          temp: number | null
          zone_name: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          kind: string
          minutes?: number | null
          requested_by?: string | null
          result?: string | null
          sent_at?: string | null
          status?: string
          temp?: number | null
          zone_name?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          kind?: string
          minutes?: number | null
          requested_by?: string | null
          result?: string | null
          sent_at?: string | null
          status?: string
          temp?: number | null
          zone_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "heating_commands_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      heating_daily: {
        Row: {
          avg_outdoor: number | null
          avg_set_temp: number | null
          avg_temp: number | null
          day: string
          heating_hours: number
          max_temp: number | null
          min_temp: number | null
          readings: number
          zone_name: string
        }
        ComputedFields: never
        Insert: {
          avg_outdoor?: number | null
          avg_set_temp?: number | null
          avg_temp?: number | null
          day: string
          heating_hours?: number
          max_temp?: number | null
          min_temp?: number | null
          readings?: number
          zone_name: string
        }
        Update: {
          avg_outdoor?: number | null
          avg_set_temp?: number | null
          avg_temp?: number | null
          day?: string
          heating_hours?: number
          max_temp?: number | null
          min_temp?: number | null
          readings?: number
          zone_name?: string
        }
        Relationships: []
      }
      heating_hub_status: {
        Row: {
          error: string | null
          forecast: Json | null
          hub_away: boolean
          hub_holiday: boolean
          id: string
          last_seen_at: string | null
          outdoor_fetched_at: string | null
          outdoor_temp: number | null
          rollup_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          forecast?: Json | null
          hub_away?: boolean
          hub_holiday?: boolean
          id?: string
          last_seen_at?: string | null
          outdoor_fetched_at?: string | null
          outdoor_temp?: number | null
          rollup_at?: string | null
          updated_at?: string
        }
        Update: {
          error?: string | null
          forecast?: Json | null
          hub_away?: boolean
          hub_holiday?: boolean
          id?: string
          last_seen_at?: string | null
          outdoor_fetched_at?: string | null
          outdoor_temp?: number | null
          rollup_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      heating_readings: {
        Row: {
          actual_temp: number | null
          heat_on: boolean
          id: number
          outdoor_temp: number | null
          recorded_at: string
          set_temp: number | null
          zone_name: string
        }
        ComputedFields: never
        Insert: {
          actual_temp?: number | null
          heat_on?: boolean
          id?: never
          outdoor_temp?: number | null
          recorded_at?: string
          set_temp?: number | null
          zone_name: string
        }
        Update: {
          actual_temp?: number | null
          heat_on?: boolean
          id?: never
          outdoor_temp?: number | null
          recorded_at?: string
          set_temp?: number | null
          zone_name?: string
        }
        Relationships: []
      }
      heating_zones: {
        Row: {
          actual_temp: number | null
          frost_on: boolean
          heat_on: boolean
          hold_on: boolean
          hold_temp: number | null
          hold_time: string | null
          low_battery: boolean
          offline: boolean
          set_temp: number | null
          updated_at: string
          window_open: boolean
          zone_name: string
        }
        ComputedFields: never
        Insert: {
          actual_temp?: number | null
          frost_on?: boolean
          heat_on?: boolean
          hold_on?: boolean
          hold_temp?: number | null
          hold_time?: string | null
          low_battery?: boolean
          offline?: boolean
          set_temp?: number | null
          updated_at?: string
          window_open?: boolean
          zone_name: string
        }
        Update: {
          actual_temp?: number | null
          frost_on?: boolean
          heat_on?: boolean
          hold_on?: boolean
          hold_temp?: number | null
          hold_time?: string | null
          low_battery?: boolean
          offline?: boolean
          set_temp?: number | null
          updated_at?: string
          window_open?: boolean
          zone_name?: string
        }
        Relationships: []
      }
      house_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "house_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      issues: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          room_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          room_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          room_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "issues_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      linen_items: {
        Row: {
          clean_in_storage: number
          id: string
          in_laundry: number
          in_use: number
          low_stock_threshold: number
          name: string
          notes: string | null
          total_owned: number
        }
        ComputedFields: never
        Insert: {
          clean_in_storage?: number
          id?: string
          in_laundry?: number
          in_use?: number
          low_stock_threshold?: number
          name: string
          notes?: string | null
          total_owned?: number
        }
        Update: {
          clean_in_storage?: number
          id?: string
          in_laundry?: number
          in_use?: number
          low_stock_threshold?: number
          name?: string
          notes?: string | null
          total_owned?: number
        }
        Relationships: []
      }
      linen_movements: {
        Row: {
          change: number
          created_at: string
          created_by: string | null
          from_state: string | null
          id: string
          item_id: string
          reason: string | null
          task_id: string | null
          to_state: string | null
        }
        ComputedFields: never
        Insert: {
          change: number
          created_at?: string
          created_by?: string | null
          from_state?: string | null
          id?: string
          item_id: string
          reason?: string | null
          task_id?: string | null
          to_state?: string | null
        }
        Update: {
          change?: number
          created_at?: string
          created_by?: string | null
          from_state?: string | null
          id?: string
          item_id?: string
          reason?: string | null
          task_id?: string | null
          to_state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "linen_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linen_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "linen_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linen_movements_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          author_id: string
          body: string
          booking_request_id: string | null
          created_at: string
          deleted_at: string | null
          id: string
          scope: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          booking_request_id?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          scope: string
        }
        Update: {
          author_id?: string
          body?: string
          booking_request_id?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_booking_request_id_fkey"
            columns: ["booking_request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      oneshot_tasks: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          description: string
          id: string
          priority: string
          room_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          description: string
          id?: string
          priority?: string
          room_id?: string | null
          status?: string
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          priority?: string
          room_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "oneshot_tasks_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oneshot_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oneshot_tasks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      plant_waterings: {
        Row: {
          id: string
          plant_id: string
          watered_at: string
          watered_at_date: string
          watered_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          plant_id: string
          watered_at?: string
          watered_at_date?: string
          watered_by?: string | null
        }
        Update: {
          id?: string
          plant_id?: string
          watered_at?: string
          watered_at_date?: string
          watered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plant_waterings_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plant_waterings_watered_by_fkey"
            columns: ["watered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plants: {
        Row: {
          created_at: string
          frequency_days: number
          id: string
          location: string | null
          name: string
          notes: string | null
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          frequency_days?: number
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          position?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          frequency_days?: number
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          position?: number
          updated_at?: string
        }
        Relationships: []
      }
      prearrival_checks: {
        Row: {
          booking_request_id: string
          checked_at: string
          checked_by: string | null
          id: string
          room_id: string | null
          template_id: string
        }
        ComputedFields: never
        Insert: {
          booking_request_id: string
          checked_at?: string
          checked_by?: string | null
          id?: string
          room_id?: string | null
          template_id: string
        }
        Update: {
          booking_request_id?: string
          checked_at?: string
          checked_by?: string | null
          id?: string
          room_id?: string | null
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prearrival_checks_booking_request_id_fkey"
            columns: ["booking_request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prearrival_checks_checked_by_fkey"
            columns: ["checked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prearrival_checks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prearrival_checks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "prearrival_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      prearrival_templates: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          room_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          room_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prearrival_templates_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          accessibility_mode: string
          calendar_token: string | null
          created_at: string
          full_name: string
          id: string
          is_deleted: boolean
          phone: string | null
          push_subscription: Json | null
          role: Database["public"]["Enums"]["user_role"]
        }
        ComputedFields: never
        Insert: {
          accessibility_mode?: string
          calendar_token?: string | null
          created_at?: string
          full_name: string
          id: string
          is_deleted?: boolean
          phone?: string | null
          push_subscription?: Json | null
          role?: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          accessibility_mode?: string
          calendar_token?: string | null
          created_at?: string
          full_name?: string
          id?: string
          is_deleted?: boolean
          phone?: string | null
          push_subscription?: Json | null
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      room_linen: {
        Row: {
          clean_count: number
          dirty_count: number
          expected_count: number
          id: string
          item_type: string
          notes: string | null
          room_id: string
          size: string | null
          updated_at: string
          updated_by: string | null
          washing_count: number
        }
        ComputedFields: never
        Insert: {
          clean_count?: number
          dirty_count?: number
          expected_count?: number
          id?: string
          item_type: string
          notes?: string | null
          room_id: string
          size?: string | null
          updated_at?: string
          updated_by?: string | null
          washing_count?: number
        }
        Update: {
          clean_count?: number
          dirty_count?: number
          expected_count?: number
          id?: string
          item_type?: string
          notes?: string | null
          room_id?: string
          size?: string | null
          updated_at?: string
          updated_by?: string | null
          washing_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "room_linen_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_linen_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          can_fit_cot: boolean
          cleaning_status: Database["public"]["Enums"]["cleaning_status"]
          created_at: string
          description: string | null
          floor: number | null
          height: number
          id: string
          is_owner_room: boolean
          linked_bedroom_id: string | null
          manual_turnover_at: string | null
          name: string
          notes: string | null
          pos_x: number
          pos_y: number
          room_type: string
          width: number
        }
        ComputedFields: never
        Insert: {
          can_fit_cot?: boolean
          cleaning_status?: Database["public"]["Enums"]["cleaning_status"]
          created_at?: string
          description?: string | null
          floor?: number | null
          height?: number
          id?: string
          is_owner_room?: boolean
          linked_bedroom_id?: string | null
          manual_turnover_at?: string | null
          name: string
          notes?: string | null
          pos_x?: number
          pos_y?: number
          room_type?: string
          width?: number
        }
        Update: {
          can_fit_cot?: boolean
          cleaning_status?: Database["public"]["Enums"]["cleaning_status"]
          created_at?: string
          description?: string | null
          floor?: number | null
          height?: number
          id?: string
          is_owner_room?: boolean
          linked_bedroom_id?: string | null
          manual_turnover_at?: string | null
          name?: string
          notes?: string | null
          pos_x?: number
          pos_y?: number
          room_type?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "rooms_linked_bedroom_id_fkey"
            columns: ["linked_bedroom_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      task_completions: {
        Row: {
          completed_at: string
          completed_at_date: string
          completed_by: string | null
          id: string
          notes: string | null
          task_template_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          completed_at_date?: string
          completed_by?: string | null
          id?: string
          notes?: string | null
          task_template_id: string
        }
        Update: {
          completed_at?: string
          completed_at_date?: string
          completed_by?: string | null
          id?: string
          notes?: string | null
          task_template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_completions_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_completions_task_template_id_fkey"
            columns: ["task_template_id"]
            isOneToOne: false
            referencedRelation: "cleaner_tasks_today"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_completions_task_template_id_fkey"
            columns: ["task_template_id"]
            isOneToOne: false
            referencedRelation: "task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      task_templates: {
        Row: {
          active: boolean
          created_at: string
          default_checklist: NonNullable<Json>
          estimated_minutes: number | null
          frequency: Database["public"]["Enums"]["task_frequency"] | null
          frequency_days: number | null
          id: string
          is_turnaround: boolean
          name: string
          notes: string | null
          room_id: string | null
          task_kind: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          default_checklist?: NonNullable<Json>
          estimated_minutes?: number | null
          frequency?: Database["public"]["Enums"]["task_frequency"] | null
          frequency_days?: number | null
          id?: string
          is_turnaround?: boolean
          name: string
          notes?: string | null
          room_id?: string | null
          task_kind?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          default_checklist?: NonNullable<Json>
          estimated_minutes?: number | null
          frequency?: Database["public"]["Enums"]["task_frequency"] | null
          frequency_days?: number | null
          id?: string
          is_turnaround?: boolean
          name?: string
          notes?: string | null
          room_id?: string | null
          task_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_templates_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          checklist: NonNullable<Json>
          cleaner_notes: string | null
          completed_at: string | null
          created_at: string
          due_date: string
          due_time: string | null
          id: string
          photo_urls: string[] | null
          related_booking_id: string | null
          room_id: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["task_status"]
          template_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          checklist?: NonNullable<Json>
          cleaner_notes?: string | null
          completed_at?: string | null
          created_at?: string
          due_date: string
          due_time?: string | null
          id?: string
          photo_urls?: string[] | null
          related_booking_id?: string | null
          room_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          template_id?: string | null
          title: string
        }
        Update: {
          assigned_to?: string | null
          checklist?: NonNullable<Json>
          cleaner_notes?: string | null
          completed_at?: string | null
          created_at?: string
          due_date?: string
          due_time?: string | null
          id?: string
          photo_urls?: string[] | null
          related_booking_id?: string | null
          room_id?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          template_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_related_booking_id_fkey"
            columns: ["related_booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "cleaner_tasks_today"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      user_feature_prefs: {
        Row: {
          email_notifications: boolean
          show_chat: boolean
          show_contacts: boolean
          show_expenses: boolean
          show_wiki: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email_notifications?: boolean
          show_chat?: boolean
          show_contacts?: boolean
          show_expenses?: boolean
          show_wiki?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          email_notifications?: boolean
          show_chat?: boolean
          show_contacts?: boolean
          show_expenses?: boolean
          show_wiki?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_feature_prefs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_room_order: {
        Row: {
          id: string
          position: number
          room_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          position: number
          room_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          position?: number
          room_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_room_order_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_room_order_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wiki_pages: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          is_pinned: boolean
          slug: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_pinned?: boolean
          slug: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_pinned?: boolean
          slug?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wiki_pages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wiki_pages_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      cleaner_tasks_today: {
        Row: {
          days_overdue: number | null
          floor: number | null
          frequency_days: number | null
          id: string | null
          is_turnaround: boolean | null
          last_completed_at: string | null
          last_completed_date: string | null
          name: string | null
          next_due_date: string | null
          notes: string | null
          room_id: string | null
          room_name: string | null
          room_state: string | null
          room_type: string | null
          status: string | null
          task_kind: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "task_templates_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      fg_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      fg_is_cleaner: { Args: Record<PropertyKey, never>; Returns: boolean }
      fg_replace_bed_assignments: {
        Args: { p_bed_ids: string[]; p_request_id: string }
        Returns: number
      }
      fg_room_state: { Args: { p_room_id: string }; Returns: string }
      heating_rollup: { Args: { p_since: string }; Returns: undefined }
      heating_zone_models: {
        Args: { p_days?: number }
        Returns: {
          c: number
          h: number
          heating_share: number
          k: number
          r2: number
          samples: number
          zone_name: string
        }[]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_approved: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_cleaner: { Args: Record<PropertyKey, never>; Returns: boolean }
      run_daily_rollover: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      bed_type:
        | "single"
        | "double"
        | "king"
        | "super_king"
        | "twin"
        | "sofa_bed"
        | "cot"
        | "bunk"
      booking_request_status: "pending" | "approved" | "declined" | "cancelled"
      booking_status:
        | "requested"
        | "approved"
        | "declined"
        | "cancelled"
        | "checked_out"
      cleaning_status:
        | "clean"
        | "occupied"
        | "needs_cleaning"
        | "in_progress"
        | "ready"
      task_frequency: "daily" | "weekly" | "monthly" | "turnaround" | "one_off"
      task_status: "pending" | "in_progress" | "done" | "skipped"
      user_role: "admin" | "family" | "cleaner" | "pending"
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
      bed_type: [
        "single",
        "double",
        "king",
        "super_king",
        "twin",
        "sofa_bed",
        "cot",
        "bunk",
      ],
      booking_request_status: ["pending", "approved", "declined", "cancelled"],
      booking_status: [
        "requested",
        "approved",
        "declined",
        "cancelled",
        "checked_out",
      ],
      cleaning_status: [
        "clean",
        "occupied",
        "needs_cleaning",
        "in_progress",
        "ready",
      ],
      task_frequency: ["daily", "weekly", "monthly", "turnaround", "one_off"],
      task_status: ["pending", "in_progress", "done", "skipped"],
      user_role: ["admin", "family", "cleaner", "pending"],
    },
  },
} as const
