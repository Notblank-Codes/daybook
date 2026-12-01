// Public settings for sync. These are safe to ship in the app: the anon key only
// works together with Row Level Security. The service role key never goes here.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const POWERSYNC_URL = import.meta.env.VITE_POWERSYNC_URL as string | undefined;

export const SYNC_CONFIGURED = !!(SUPABASE_URL && SUPABASE_ANON_KEY && POWERSYNC_URL);
