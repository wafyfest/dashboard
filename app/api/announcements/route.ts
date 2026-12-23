import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getMainSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    '';
  const key =
    serviceKey && serviceKey !== 'your-service-role-key' ? serviceKey : anonKey;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET() {
  const db = getMainSupabase();
  if (!db) {
    return NextResponse.json({ announcements: [] }, { status: 200 });
  }

  const { data, error } = await db
    .from('announcements')
    .select(
      'id, title, message, priority, target_type, target_role, target_college_affl_no, target_chest_no, target_stage_id, action_url, action_label, require_ack, is_active, expires_at, created_at'
    )
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ announcements: [] }, { status: 200 });
  }

  // Deduplicate by announcement ID
  const deduped = Array.from(
    new Map((data || []).map((row) => [row.id, row])).values()
  );

  return NextResponse.json(
    { announcements: deduped },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    }
  );
}
