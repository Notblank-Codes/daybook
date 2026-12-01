import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, SYNC_CONFIGURED } from './config';

// Sessions persist and refresh themselves, so you rarely need to sign in again.
export const supabase: SupabaseClient | null = SYNC_CONFIGURED
  ? createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;
