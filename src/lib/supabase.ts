import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

// Vite substitutes empty strings when an environment variable is absent. Treat
// template values as missing too, so users see a useful setup message instead
// of a misleading network "Failed to fetch" from the example URL.
export const supabaseConfigured = Boolean(
  url && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) &&
  key && !/your-|placeholder|example/i.test(key) &&
  (key.startsWith('sb_publishable_') || key.startsWith('eyJ')),
)
export const supabase = createClient(
  supabaseConfigured ? url! : 'https://example.supabase.co',
  supabaseConfigured ? key! : 'development-placeholder-key',
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
)
