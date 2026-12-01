import { createClient } from '@supabase/supabase-js';

// Public project address and publishable key: safe to ship inside the app.
// Row Level Security in the database makes sure each user only reaches their own row.
export const SUPABASE_URL = 'https://tbjmgczkuaqwmutoppmf.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_UCrqH9vGH0AG-1_1BJSf0w_NN93RFLb';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'debtstrike.auth' },
});

/** Where password-reset and confirm-email links send people back to. */
export const appUrl = () => location.origin + location.pathname;
