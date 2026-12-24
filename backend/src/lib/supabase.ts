import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  getSupabaseConfig,
  getSupabaseSecretConfig,
} from "../config.ts";
import type { Database } from "./database.types.ts";

let readClient: SupabaseClient<Database> | undefined;
let writeClient: SupabaseClient<Database> | undefined;

export function getSupabaseClient() {
  if (!readClient) {
    const { url, key } = getSupabaseConfig();
    readClient = createClient<Database>(url, key, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
  }

  return readClient;
}

export function getSupabaseAdminClient() {
  if (!writeClient) {
    const { url, key } = getSupabaseSecretConfig();
    writeClient = createClient<Database>(url, key, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
  }

  return writeClient;
}
