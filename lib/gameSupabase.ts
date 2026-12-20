import { createClient, SupabaseClient } from '@supabase/supabase-js';

const gameSupabaseUrl = process.env.NEXT_PUBLIC_GAME_SUPABASE_URL || '';
const gameSupabaseAnonKey = process.env.NEXT_PUBLIC_GAME_SUPABASE_ANON_KEY || '';
const gameSupabaseServiceKey = process.env.GAME_SUPABASE_SERVICE_ROLE_KEY || '';

let _clientInstance: SupabaseClient | null = null;
let _adminInstance: SupabaseClient | null = null;

/**
 * Client-side Secondary Supabase instance (Fest Mood, Stories, Buzz, Polls).
 * Uses NEXT_PUBLIC_GAME_SUPABASE_ANON_KEY. Returns null if env vars are not yet configured.
 */
export function getGameSupabase(): SupabaseClient | null {
  if (!gameSupabaseUrl || !gameSupabaseAnonKey) return null;
  if (!_clientInstance) {
    _clientInstance = createClient(gameSupabaseUrl, gameSupabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: 'wafy_game_supabase_auth',
      },
    });
  }
  return _clientInstance;
}

export const gameSupabase = getGameSupabase();

/**
 * Server-side Secondary Supabase Admin instance (API routes ONLY).
 * Uses GAME_SUPABASE_SERVICE_ROLE_KEY to bypass RLS for verified writes and storage cleanup.
 */
export function getGameSupabaseAdmin(): SupabaseClient | null {
  if (typeof window !== 'undefined') {
    throw new Error('gameSupabaseAdmin must never be imported or used in browser code.');
  }
  if (!gameSupabaseUrl || !gameSupabaseServiceKey) return null;
  if (!_adminInstance) {
    _adminInstance = createClient(gameSupabaseUrl, gameSupabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return _adminInstance;
}

export const gameSupabaseAdmin = typeof window === 'undefined' ? getGameSupabaseAdmin() : null;

export function isGameSupabaseConfigured(): boolean {
  return Boolean(gameSupabaseUrl && gameSupabaseServiceKey);
}

let _primaryAdminInstance: SupabaseClient | null = null;

/**
 * Server-side Primary Supabase Admin instance (API routes ONLY).
 * Used by Fest Mood routes that read official stages, schedules, events, and colleges.
 */
export function getPrimarySupabaseAdmin(): SupabaseClient | null {
  if (typeof window !== 'undefined') {
    throw new Error('getPrimarySupabaseAdmin must never be imported or used in browser code.');
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  const key =
    serviceKey && serviceKey !== 'your-service-role-key' ? serviceKey : anonKey;
  if (!url || !key) return null;
  if (!_primaryAdminInstance) {
    _primaryAdminInstance = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return _primaryAdminInstance;
}
