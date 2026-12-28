export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      /** Shared meal library: the app can only read it. */
      /** Written only by the server's monthly clean-up. */
      monthly_summaries: {
        Row: {
          user_id: string;
          month: string;
          days_logged: number;
          meals_count: number;
          avg_calories: number | null;
          avg_protein_g: number | null;
          avg_carbs_g: number | null;
          avg_fat_g: number | null;
          days_on_target: number;
          avg_water_ml: number | null;
          weight_start_kg: number | null;
          weight_end_kg: number | null;
          weight_avg_kg: number | null;
          top_foods: { name: string; times: number }[];
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      preset_meals: {
        Row: {
          id: string;
          position: number;
          kind: 'home' | 'outside';
          cuisine: string;
          chain: string | null;
          name: string;
          meals: string[];
          serving: string;
          serving_size_g: number;
          calories: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          fiber_g: number | null;
          ingredients: string[];
          source_url: string | null;
          confidence: 'official_uae' | 'estimate';
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      inventory_items: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          brand: string | null;
          barcode: string | null;
          quantity: number;
          unit: string;
          category: string | null;
          notes: string | null;
          image_url: string | null;
          calories: number | null;
          protein_g: number | null;
          carbs_g: number | null;
          fat_g: number | null;
          serving_size_g: number | null;
          source: string;
          expiry_date: string | null;
          low_at: number | null;
          unit_size_g: number | null;
          usual_qty: number | null;
          shop_skip: boolean;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          brand?: string | null;
          barcode?: string | null;
          quantity?: number;
          unit?: string;
          category?: string | null;
          notes?: string | null;
          image_url?: string | null;
          calories?: number | null;
          protein_g?: number | null;
          carbs_g?: number | null;
          fat_g?: number | null;
          serving_size_g?: number | null;
          source?: string;
          expiry_date?: string | null;
          low_at?: number | null;
          unit_size_g?: number | null;
          usual_qty?: number | null;
          shop_skip?: boolean;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          brand?: string | null;
          barcode?: string | null;
          quantity?: number;
          unit?: string;
          category?: string | null;
          notes?: string | null;
          image_url?: string | null;
          calories?: number | null;
          protein_g?: number | null;
          carbs_g?: number | null;
          fat_g?: number | null;
          serving_size_g?: number | null;
          source?: string;
          expiry_date?: string | null;
          low_at?: number | null;
          unit_size_g?: number | null;
          usual_qty?: number | null;
          shop_skip?: boolean;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          email: string | null;
          display_name: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email?: string | null;
          display_name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string | null;
          display_name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type InventoryItem = Database['public']['Tables']['inventory_items']['Row'];
export type InventoryItemInsert =
  Database['public']['Tables']['inventory_items']['Insert'];
export type InventoryItemUpdate =
  Database['public']['Tables']['inventory_items']['Update'];
export type AuthProfile = Database['public']['Tables']['profiles']['Row'];
