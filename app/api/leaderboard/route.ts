import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { LeaderboardEntry, College, Item, Result } from '@/lib/types/fest';
import { computeChampionshipStandings, getPointTableMode } from '@/lib/utils/championshipStandings';
import { fetchAllPublishedResults } from '@/lib/server/supabasePagination';

export const runtime = 'nodejs';

const getCachedLeaderboard = unstable_cache(
  async () => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    const supabaseKey =
      serviceRoleKey && serviceRoleKey !== 'your-service-role-key'
        ? serviceRoleKey
        : publicKey;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Database credentials not configured');
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [collegesRes, resultsRes, eventsRes, settingsRes] = await Promise.all([
      supabase
        .from('colleges')
        .select('id, affl_no, name, short_name, type, place, st_pre_foundation, st_foundation, st_thamheediya, st_aliya')
        .order('affl_no', { ascending: true }),
      fetchAllPublishedResults(
        supabase,
        'id, item_id, college_affl_no, rank, points, published'
      ),
      supabase
        .from('events')
        .select('item_id, item_code, name_eng, phase, category, mode, point_type, tabulation'),
      supabase
        .from('fest_settings')
        .select('point_table_locked, point_table_hidden_sections')
        .limit(1)
        .maybeSingle(),
    ]);

    if (collegesRes.error || resultsRes.error || eventsRes.error) {
      const dbError = collegesRes.error || resultsRes.error || eventsRes.error;
      throw new Error(dbError?.message || 'Database error computing leaderboard');
    }

    const settings = settingsRes.data as {
      point_table_locked?: boolean;
      point_table_hidden_sections?: string[];
    } | null;
    const hiddenSections = Array.isArray(settings?.point_table_hidden_sections)
      ? settings.point_table_hidden_sections
      : [];
    const tableMode = getPointTableMode(hiddenSections);
    const isLocked =
      Boolean(settings?.point_table_locked) || hiddenSections.includes('overall');

    if (isLocked) {
      return {
        success: true,
        source: 'championship_percentage',
        tableMode,
        locked: true,
        pointTableLocked: Boolean(settings?.point_table_locked),
        hiddenSections,
        data: [] as LeaderboardEntry[],
        count: 0,
        generated_at: new Date().toISOString(),
      };
    }

    const colleges = (collegesRes.data || []).map((c: any) => ({
      ...c,
      affl_no: Number(c.affl_no),
      code: c.short_name || c.code || '',
    })) as College[];

    const items = (eventsRes.data || []).map((ev: any) => ({
      ...ev,
      id: ev.item_id,
      item_id: Number(ev.item_id),
    })) as Item[];

    const results = (resultsRes.data || []).map((r: any) => ({
      ...r,
      item_id: r.item_id != null ? Number(r.item_id) : null,
      college_affl_no: r.college_affl_no != null ? Number(r.college_affl_no) : null,
      rank: r.rank != null ? Number(r.rank) : null,
      points: Number(r.points) || 0,
      published: Boolean(r.published),
    })) as Result[];

    const standings = computeChampionshipStandings({
      colleges,
      items,
      results,
      section: 'overall',
      rankingMode: tableMode,
    });

    const formatted: LeaderboardEntry[] = standings.map((s) => ({
      rank: s.rank,
      college: s.college,
      points: s.points,
      percentage: Number(s.percentage.toFixed(2)),
      gold: s.gold,
      silver: s.silver,
      bronze: s.bronze,
      total_medals: s.totalMedals,
    }));

    return {
      success: true,
      source: 'championship_percentage',
      tableMode,
      locked: false,
      pointTableLocked: Boolean(settings?.point_table_locked),
      hiddenSections,
      data: formatted,
      count: formatted.length,
      generated_at: new Date().toISOString(),
    };
  },
  ['public-leaderboard-v1'],
  { revalidate: 60, tags: ['public-snapshot'] }
);

export async function GET() {
  try {
    const payload = await getCachedLeaderboard();
    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (err: any) {
    console.error('[API /api/leaderboard] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Server error computing leaderboard' },
      { status: 500 }
    );
  }
}
