import { createClient } from '@supabase/supabase-js'

/**
 * Service role client. Bypasses row level security, so use it only in server
 * code, after the caller has been authenticated, and never expose the key.
 * Used for writes the database refuses to ordinary users (plan, subscription,
 * account deletion, blog posts).
 */
export function createAdminClient() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  }
  if (key === process.env.SUPABASE_PRIVATE_KEY) {
    // SUPABASE_PRIVATE_KEY is shipped to browsers (see next.config.mjs).
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is set to the public key')
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
