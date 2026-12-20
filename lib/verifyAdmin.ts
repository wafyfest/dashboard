import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getGameSupabaseAdmin } from './gameSupabase';

const ALLOWED_ADMIN_EMAILS = new Set([
  'festmood@wafyfest.in',
  'festmode@gmail.com',
]);

export type VerifyAdminResult =
  | { ok: true; admin: SupabaseClient; user: User }
  | { ok: false; response: NextResponse };

/**
 * Verifies the incoming Authorization: Bearer <access_token> header against
 * Secondary Supabase Auth and confirms user.email === 'festmode@gmail.com'.
 */
export async function verifyFestMoodAdmin(
  req: NextRequest
): Promise<VerifyAdminResult> {
  const admin = getGameSupabaseAdmin();
  if (!admin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Secondary Supabase is not configured.' },
        { status: 503 }
      ),
    };
  }

  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Missing Authorization Bearer token.' },
        { status: 401 }
      ),
    };
  }

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid or expired admin session.' },
        { status: 401 }
      ),
    };
  }

  if (!ALLOWED_ADMIN_EMAILS.has((data.user.email || '').toLowerCase())) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden: unauthorized admin account.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, admin, user: data.user };
}
