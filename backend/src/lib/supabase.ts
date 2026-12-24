import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "../config.ts";

let client: ReturnType<typeof createClient> | undefined;

export function getSupabaseClient() {
  if (!client) {
    const { url, key } = getSupabaseConfig();
    client = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
  }

  return client;
}
