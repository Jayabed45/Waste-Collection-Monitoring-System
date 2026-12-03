// Generated from the migrated PostgreSQL catalog.
export type Database = {
  public: {
    Tables: {
      announcements: {
        Row: {
          id: string;
          title: string;
          content: string;
          created_by: string;
          published_at: string | null;
          is_published: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          content: string;
          created_by: string;
          published_at?: string | null;
          is_published?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          content?: string;
          created_by?: string;
          published_at?: string | null;
          is_published?: boolean;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "announcements_created_by_fkey"; columns: ["created_by"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      areas: {
        Row: {
          id: string;
          name: string;
          city: string | null;
          province: string | null;
          locality: string | null;
          description: string | null;
          boundary: unknown;
          center_latitude: number | null;
          center_longitude: number | null;
          created_by: string | null;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          city?: string | null;
          province?: string | null;
          locality?: string | null;
          description?: string | null;
          boundary: unknown;
          center_latitude?: number | null;
          center_longitude?: number | null;
          created_by?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          city?: string | null;
          province?: string | null;
          locality?: string | null;
          description?: string | null;
          boundary?: unknown;
          center_latitude?: number | null;
          center_longitude?: number | null;
          created_by?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "areas_created_by_fkey"; columns: ["created_by"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      assignments: {
        Row: {
          id: string;
          collector_id: string;
          truck_id: string;
          schedule_id: string;
          assigned_by: string;
          assigned_at: string;
        };
        Insert: {
          id?: string;
          collector_id: string;
          truck_id: string;
          schedule_id: string;
          assigned_by: string;
          assigned_at?: string;
        };
        Update: {
          id?: string;
          collector_id?: string;
          truck_id?: string;
          schedule_id?: string;
          assigned_by?: string;
          assigned_at?: string;
        };
        Relationships: [
          { foreignKeyName: "assignments_assigned_by_fkey"; columns: ["assigned_by"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "assignments_collector_id_fkey"; columns: ["collector_id"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "assignments_schedule_id_fkey"; columns: ["schedule_id"]; referencedRelation: "schedules"; referencedColumns: ["id"] },
          { foreignKeyName: "assignments_truck_id_fkey"; columns: ["truck_id"]; referencedRelation: "trucks"; referencedColumns: ["id"] },
        ];
      };
      collection_logs: {
        Row: {
          id: string;
          trip_id: string;
          residence_id: string | null;
          residence_address: string | null;
          status: Database['public']['Enums']['log_status'];
          remarks: string | null;
          collected_at: string;
        };
        Insert: {
          id?: string;
          trip_id: string;
          residence_id?: string | null;
          residence_address?: string | null;
          status: Database['public']['Enums']['log_status'];
          remarks?: string | null;
          collected_at?: string;
        };
        Update: {
          id?: string;
          trip_id?: string;
          residence_id?: string | null;
          residence_address?: string | null;
          status?: Database['public']['Enums']['log_status'];
          remarks?: string | null;
          collected_at?: string;
        };
        Relationships: [
          { foreignKeyName: "collection_logs_residence_id_fkey"; columns: ["residence_id"]; referencedRelation: "residences"; referencedColumns: ["id"] },
          { foreignKeyName: "collection_logs_trip_id_fkey"; columns: ["trip_id"]; referencedRelation: "collection_trips"; referencedColumns: ["id"] },
        ];
      };
      collection_trips: {
        Row: {
          id: string;
          assignment_id: string;
          collector_id: string;
          truck_id: string;
          started_at: string;
          ended_at: string | null;
          status: Database['public']['Enums']['trip_status'];
        };
        Insert: {
          id?: string;
          assignment_id: string;
          collector_id: string;
          truck_id: string;
          started_at?: string;
          ended_at?: string | null;
          status?: Database['public']['Enums']['trip_status'];
        };
        Update: {
          id?: string;
          assignment_id?: string;
          collector_id?: string;
          truck_id?: string;
          started_at?: string;
          ended_at?: string | null;
          status?: Database['public']['Enums']['trip_status'];
        };
        Relationships: [
          { foreignKeyName: "collection_trips_assignment_id_collector_id_truck_id_fkey"; columns: ["assignment_id","collector_id","truck_id"]; referencedRelation: "assignments"; referencedColumns: ["id","collector_id","truck_id"] },
        ];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          schedule_id: string | null;
          trip_id: string | null;
          assignment_id: string | null;
          title: string;
          message: string;
          type: string;
          delivery_status: Database['public']['Enums']['delivery_status'];
          is_read: boolean;
          sent_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          schedule_id?: string | null;
          trip_id?: string | null;
          assignment_id?: string | null;
          title: string;
          message: string;
          type: string;
          delivery_status?: Database['public']['Enums']['delivery_status'];
          is_read?: boolean;
          sent_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          schedule_id?: string | null;
          trip_id?: string | null;
          assignment_id?: string | null;
          title?: string;
          message?: string;
          type?: string;
          delivery_status?: Database['public']['Enums']['delivery_status'];
          is_read?: boolean;
          sent_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "notifications_schedule_id_fkey"; columns: ["schedule_id"]; referencedRelation: "schedules"; referencedColumns: ["id"] },
          { foreignKeyName: "notifications_trip_id_fkey"; columns: ["trip_id"]; referencedRelation: "collection_trips"; referencedColumns: ["id"] },
          { foreignKeyName: "notifications_assignment_id_fkey"; columns: ["assignment_id"]; referencedRelation: "assignments"; referencedColumns: ["id"] },
          { foreignKeyName: "notifications_user_id_fkey"; columns: ["user_id"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          phone_number: string | null;
          avatar_url: string | null;
          role: Database['public']['Enums']['user_role'];
          status: Database['public']['Enums']['account_status'];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          phone_number?: string | null;
          avatar_url?: string | null;
          role?: Database['public']['Enums']['user_role'];
          status?: Database['public']['Enums']['account_status'];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          phone_number?: string | null;
          avatar_url?: string | null;
          role?: Database['public']['Enums']['user_role'];
          status?: Database['public']['Enums']['account_status'];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
      push_tokens: {
        Row: {
          id: string;
          user_id: string;
          expo_push_token: string;
          platform: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          expo_push_token: string;
          platform: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          expo_push_token?: string;
          platform?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "push_tokens_user_id_fkey"; columns: ["user_id"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      reports: {
        Row: {
          id: string;
          reported_by: string;
          category: string;
          description: string;
          image_url: string | null;
          status: Database['public']['Enums']['report_status'];
          resolved_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reported_by?: string;
          category: string;
          description: string;
          image_url?: string | null;
          status?: Database['public']['Enums']['report_status'];
          resolved_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          reported_by?: string;
          category?: string;
          description?: string;
          image_url?: string | null;
          status?: Database['public']['Enums']['report_status'];
          resolved_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "reports_reported_by_fkey"; columns: ["reported_by"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "reports_resolved_by_fkey"; columns: ["resolved_by"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      residences: {
        Row: {
          id: string;
          resident_id: string;
          area_id: string | null;
          address: string;
          region: string | null;
          city: string | null;
          barangay: string | null;
          latitude: number;
          longitude: number;
          location: unknown | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          resident_id: string;
          area_id?: string | null;
          address: string;
          region?: string | null;
          city?: string | null;
          barangay?: string | null;
          latitude: number;
          longitude: number;
          location?: never;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          resident_id?: string;
          area_id?: string | null;
          address?: string;
          region?: string | null;
          city?: string | null;
          barangay?: string | null;
          latitude?: number;
          longitude?: number;
          location?: never;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "residences_area_id_fkey"; columns: ["area_id"]; referencedRelation: "areas"; referencedColumns: ["id"] },
          { foreignKeyName: "residences_resident_id_fkey"; columns: ["resident_id"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      routes: {
        Row: {
          id: string;
          area_id: string;
          created_by: string | null;
          route_name: string;
          route_path: unknown | null;
          barangays: string[];
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          area_id: string;
          created_by?: string | null;
          route_name: string;
          route_path?: unknown | null;
          barangays?: string[];
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          area_id?: string;
          created_by?: string | null;
          route_name?: string;
          route_path?: unknown | null;
          barangays?: string[];
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "routes_area_id_fkey"; columns: ["area_id"]; referencedRelation: "areas"; referencedColumns: ["id"] },
          { foreignKeyName: "routes_created_by_fkey"; columns: ["created_by"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ];
      };
      schedules: {
        Row: {
          id: string;
          route_id: string;
          collection_date: string;
          start_time: string;
          end_time: string;
          waste_type: string;
          status: Database['public']['Enums']['schedule_status'];
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          route_id: string;
          collection_date: string;
          start_time: string;
          end_time: string;
          waste_type?: string;
          status?: Database['public']['Enums']['schedule_status'];
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          route_id?: string;
          collection_date?: string;
          start_time?: string;
          end_time?: string;
          waste_type?: string;
          status?: Database['public']['Enums']['schedule_status'];
          created_by?: string;
          created_at?: string;
        };
        Relationships: [
          { foreignKeyName: "schedules_created_by_fkey"; columns: ["created_by"]; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "schedules_route_id_fkey"; columns: ["route_id"]; referencedRelation: "routes"; referencedColumns: ["id"] },
        ];
      };
      truck_locations: {
        Row: {
          truck_id: string;
          trip_id: string;
          latitude: number;
          longitude: number;
          location: unknown | null;
          speed: number | null;
          heading: number | null;
          accuracy: number;
          updated_at: string;
        };
        Insert: {
          truck_id: string;
          trip_id: string;
          latitude: number;
          longitude: number;
          location?: never;
          speed?: number | null;
          heading?: number | null;
          accuracy: number;
          updated_at?: string;
        };
        Update: {
          truck_id?: string;
          trip_id?: string;
          latitude?: number;
          longitude?: number;
          location?: never;
          speed?: number | null;
          heading?: number | null;
          accuracy?: number;
          updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "truck_locations_trip_id_truck_id_fkey"; columns: ["trip_id","truck_id"]; referencedRelation: "collection_trips"; referencedColumns: ["id","truck_id"] },
          { foreignKeyName: "truck_locations_truck_id_fkey"; columns: ["truck_id"]; referencedRelation: "trucks"; referencedColumns: ["id"] },
        ];
      };
      trucks: {
        Row: {
          id: string;
          truck_number: string;
          plate_number: string;
          capacity_kg: number;
          status: Database['public']['Enums']['truck_status'];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          truck_number: string;
          plate_number: string;
          capacity_kg: number;
          status?: Database['public']['Enums']['truck_status'];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          truck_number?: string;
          plate_number?: string;
          capacity_kg?: number;
          status?: Database['public']['Enums']['truck_status'];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
        ];
      };
    };
    Views: { admin_users: { Row: { user_id: string | null }; Relationships: [] } };
    Functions: {
      register_push_token: { Args: { token_value: string; platform_value: string }; Returns: undefined };
      pickup_service_area: { Args: { lng: number; lat: number }; Returns: string | null };
      admin_city_households: {
        Args: { target_region: string; target_city: string };
        Returns: {
          id: string; resident_name: string; address: string; latitude: number; longitude: number;
          waste_description: string | null; image_url: string | null; reported_at: string | null;
          barangay: string | null;
        }[];
      };
      collector_itinerary: { Args: { target_route: string }; Returns: { path: {coordinates: [number, number][]} | null; stop_ids: string[] }[] };
      dashboard_totals: { Args: Record<never, never>; Returns: { today: number; residents: number; routes: number; active: number }[] };
      resident_schedule_collectors: {
        Args: Record<never, never>;
        Returns: { schedule_id: string; collector_names: string[] }[];
      };
      set_account_access: {
        Args: { target_id: string; requested_role: Database['public']['Enums']['user_role']; requested_status: Database['public']['Enums']['account_status'] };
        Returns: undefined;
      };
    };
    Enums: {
      account_status: "pending" | "active" | "inactive" | "suspended";
      delivery_status: "queued" | "submitted" | "delivered" | "failed";
      log_status: "collected" | "missed" | "skipped";
      report_status: "open" | "reviewing" | "resolved" | "closed";
      schedule_status: "scheduled" | "cancelled" | "completed";
      trip_status: "active" | "paused" | "completed" | "cancelled";
      truck_status: "available" | "maintenance" | "retired";
      user_role: "admin" | "resident" | "collector";
    };
    CompositeTypes: Record<never, never>;
  };
};
