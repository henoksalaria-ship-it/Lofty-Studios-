// @ts-nocheck
// Minimal production database typing for Lofty Studios v1.0.
// The app intentionally uses a relaxed table map so migrations can evolve without
// regenerating this file after every schema change.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type GenericTable = {
  Row: Record<string, any>;
  Insert: Record<string, any>;
  Update: Record<string, any>;
  Relationships: any[];
};

export type Database = {
  public: {
    Tables: Record<string, GenericTable>;
    Views: Record<string, never>;
    Functions: Record<string, { Args: Record<string, any>; Returns: any }>;
    Enums: Record<string, string>;
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends string> = Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends string> = Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends string> = Database["public"]["Tables"][T]["Update"];
export type Enums<T extends string> = Database["public"]["Enums"][T];
