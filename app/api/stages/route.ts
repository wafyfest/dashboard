import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { LiveStageRow } from '@/lib/festMoodUtils';
import { DEMO_LIVE_STAGES } from '@/lib/festMoodDemo';

export const runtime = 'nodejs';

const getCachedStages = unstable_cache(
  async (): Promise<{ stages: LiveStageRow[]; demoMode: boolean }> => {
    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return { stages: DEMO_LIVE_STAGES, demoMode: true };
    }

    const { data, error } = await admin
      .from('live_stages')
      .select('stage_id, stage_name, current_event, current_college_aff, status, next_event, updated_at')
      .order('stage_id', { ascending: true });

    if (error || !data || data.length === 0) {
      return { stages: DEMO_LIVE_STAGES, demoMode: true };
    }

    return { stages: data as LiveStageRow[], demoMode: false };
  },
  ['fest-mood-live-stages-v1'],
  { revalidate: 15, tags: ['fest-mood-stages'] }
);

export async function GET() {
  try {
    const data = await getCachedStages();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load stages';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
