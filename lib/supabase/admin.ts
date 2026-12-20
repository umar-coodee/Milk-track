import { createClient } from '@supabase/supabase-js';

/** SERVER ONLY. Bypasses RLS — used just for the public /c/[token] endpoints, after the token hash is verified. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', key, { auth: { persistSession: false, autoRefreshToken: false } });
}
