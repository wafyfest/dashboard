import { createClient as createSupabaseAdmin, SupabaseClient } from '@supabase/supabase-js';

let cachedSupervisorAdmin: SupabaseClient | null = null;
let cachedFallbackAdmin: SupabaseClient | null = null;

/**
 * Returns true when a dedicated Supervisor Supabase project is configured.
 */
export function isSupervisorDbConfigured(): boolean {
  return Boolean(
    process.env.SUPERVISOR_SUPABASE_URL &&
      process.env.SUPERVISOR_SUPABASE_SERVICE_ROLE_KEY
  );
}

/**
 * Returns the Supabase Admin client for the dedicated Supervisor DB
 * (`SUPERVISOR_SUPABASE_URL` + `SUPERVISOR_SUPABASE_SERVICE_ROLE_KEY`),
 * falling back to the main DB admin client if not configured.
 */
export function getSupervisorDb(): SupabaseClient | null {
  const supUrl = process.env.SUPERVISOR_SUPABASE_URL;
  const supKey = process.env.SUPERVISOR_SUPABASE_SERVICE_ROLE_KEY;

  if (supUrl && supKey) {
    if (!cachedSupervisorAdmin) {
      cachedSupervisorAdmin = createSupabaseAdmin(supUrl, supKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
    }
    return cachedSupervisorAdmin;
  }

  const mainUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const mainKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (mainUrl && mainKey) {
    if (!cachedFallbackAdmin) {
      cachedFallbackAdmin = createSupabaseAdmin(mainUrl, mainKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
    }
    return cachedFallbackAdmin;
  }

  return null;
}

/**
 * Mirrors a write operation to the dedicated Supervisor DB without failing
 * the primary Main DB request if the Supervisor DB is temporarily unreachable.
 */
export async function mirrorToSupervisorDb(
  label: string,
  task: (supDb: SupabaseClient) => Promise<void>
): Promise<void> {
  if (!isSupervisorDbConfigured()) return;
  const supDb = getSupervisorDb();
  if (!supDb) return;
  try {
    await task(supDb);
  } catch (err) {
    console.warn(`[SupervisorDB mirror:${label}] failed:`, err instanceof Error ? err.message : err);
  }
}
