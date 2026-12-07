"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
export function sb() {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { flowType: "implicit", persistSession: true, detectSessionInUrl: true },
    });
  }
  return client;
}

export type Profile = { id: string; email: string; full_name: string; color: string; is_active: boolean; is_admin: boolean; must_change_password: boolean };
export type Folder = { id: string; name: string };
export type Board = {
  id: string; title: string; folder_id: string | null; created_by: string | null;
  updated_by: string | null; updated_at: string; deleted_at: string | null;
};
