import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { getSupervisorDb, isSupervisorDbConfigured } from '@/lib/supervisorDb';

export const runtime = 'nodejs';

const getCachedAnnouncements = unstable_cache(
  async () => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    const supabaseKey =
      serviceRoleKey && serviceRoleKey !== 'your-service-role-key'
        ? serviceRoleKey
        : publicKey;

    const db =
      supabaseUrl && supabaseKey
        ? createClient(supabaseUrl, supabaseKey, {
            auth: { autoRefreshToken: false, persistSession: false },
          })
        : isSupervisorDbConfigured()
          ? getSupervisorDb()
          : null;

    if (!db) {
      return [];
    }

    const { data, error } = await db
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return data ?? [];
  },
  ['public-announcements-v1'],
  { revalidate: 60, tags: ['public-announcements', 'public-snapshot'] }
);

export async function GET() {
  try {
    const announcements = await getCachedAnnouncements();
    return NextResponse.json(
      { announcements },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
        },
      }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to load announcements';
    return NextResponse.json({ error: message, announcements: [] }, { status: 500 });
  }
}
