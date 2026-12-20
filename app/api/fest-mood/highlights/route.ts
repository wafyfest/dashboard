import { NextResponse } from 'next/server';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getGameSupabaseAdmin();
  if (!db) {
    return NextResponse.json({ highlights: [] }, { status: 200 });
  }

  const { data, error } = await db
    .from('fest_highlights')
    .select('id, image_url, caption, created_at')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    return NextResponse.json({ highlights: [], error: error.message }, { status: 200 });
  }

  return NextResponse.json(
    { highlights: data || [] },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    }
  );
}
