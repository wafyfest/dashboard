import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { FanCupEntry } from '@/lib/festMoodUtils';
import { DEMO_FAN_CUP } from '@/lib/festMoodDemo';

export const runtime = 'nodejs';

const getCachedFanCup = unstable_cache(
  async (): Promise<{ entries: FanCupEntry[]; demoMode: boolean }> => {
    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return { entries: DEMO_FAN_CUP, demoMode: true };
    }

    const { data, error } = await admin
      .from('college_fan_cup')
      .select('aff_no, college_name, fan_points, cheers_count, stories_count, buzz_count, votes_count')
      .order('fan_points', { ascending: false })
      .order('aff_no', { ascending: true });

    if (error || !data) {
      return { entries: DEMO_FAN_CUP, demoMode: true };
    }

    const entries: FanCupEntry[] = data.map((row, idx) => ({
      rank: idx + 1,
      aff_no: String(row.aff_no || ''),
      college_name: String(row.college_name || `Campus AFF-${row.aff_no}`),
      fan_points: Number(row.fan_points || 0),
      cheers_count: Number(row.cheers_count || 0),
      stories_count: Number(row.stories_count || 0),
      buzz_count: Number(row.buzz_count || 0),
      votes_count: Number(row.votes_count || 0),
    }));

    return { entries, demoMode: false };
  },
  ['fest-mood-fan-cup-v1'],
  { revalidate: 15, tags: ['fest-mood-fan-cup'] }
);

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const cicno = (searchParams.get('cicno') || '').trim();

    const { entries, demoMode } = await getCachedFanCup();

    let personalPoints = 0;
    if (cicno) {
      const admin = getGameSupabaseAdmin();
      if (admin) {
        const { data } = await admin
          .from('students_cache')
          .select('fan_points_contributed')
          .ilike('cicno', cicno)
          .maybeSingle();
        personalPoints = Number(data?.fan_points_contributed || 0);
      } else {
        personalPoints = 35;
      }
    }

    return NextResponse.json(
      { entries, personalPoints, demoMode },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load Fan Cup';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
