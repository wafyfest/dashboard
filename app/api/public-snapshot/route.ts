import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { getSupervisorDb, isSupervisorDbConfigured } from '@/lib/supervisorDb';

export const runtime = 'nodejs';

function getAnonSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const getCachedPublicSnapshot = unstable_cache(
  async () => {
    const supabase = (isSupervisorDbConfigured() ? getSupervisorDb() : null) || getAnonSupabase();
    if (!supabase) {
      return {
        festSettings: null,
        deadlines: [],
        colleges: [],
        items: [],
        stages: [],
        schedules: [],
        results: [],
        pointsMatrix: [],
        announcements: [],
      };
    }

    const [
      festRes,
      dlRes,
      colRes,
      evtRes,
      stgRes,
      schRes,
      resRes,
      pmRes,
      annRes,
    ] = await Promise.allSettled([
      supabase.from('fest_settings').select('*').limit(1).maybeSingle(),
      supabase.from('event_deadline_settings').select('*'),
      supabase.from('colleges').select('*').order('affl_no', { ascending: true }),
      supabase.from('events').select('*').order('item_code', { ascending: true }),
      supabase.from('stages').select('id, stage_number, name, location'),
      supabase.from('schedules').select('*'),
      supabase
        .from('results')
        .select('id, item_id, college_affl_no, chest_no, mark_percentage, grade, rank, points, published, best_in_fest, created_at')
        .eq('published', true),
      supabase.from('points_matrix').select('*'),
      supabase
        .from('announcements')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
    ]);

    let festSettings =
      festRes.status === 'fulfilled' ? festRes.value.data ?? null : null;
    if (
      festSettings &&
      festSettings.replacement_fee !== undefined &&
      festSettings.replacement_fee !== null
    ) {
      festSettings = {
        ...festSettings,
        replacement_fee: Number(festSettings.replacement_fee),
      };
    }

    const rawResults =
      resRes.status === 'fulfilled' && Array.isArray(resRes.value.data)
        ? resRes.value.data
        : [];
    const dedupedMap = new Map<string, Record<string, unknown>>();
    for (const res of rawResults) {
      if (!res.published) continue;
      const cleanChest = String(res.chest_no || '').trim().toUpperCase();
      const key = cleanChest
        ? `${res.item_id}:chest:${cleanChest}`
        : `${res.item_id}:col:${res.college_affl_no ?? res.id}`;
      dedupedMap.set(key, {
        ...res,
        code_letter: null,
        item_id: Number(res.item_id),
        college_affl_no: res.college_affl_no ? Number(res.college_affl_no) : null,
        mark_percentage: res.mark_percentage !== null ? Number(res.mark_percentage) : null,
        rank: res.rank !== null ? Number(res.rank) : null,
        points: res.points !== null ? Number(res.points) : 0,
        published: Boolean(res.published),
      });
    }

    return {
      festSettings,
      deadlines:
        dlRes.status === 'fulfilled' && Array.isArray(dlRes.value.data)
          ? dlRes.value.data
          : [],
      colleges:
        colRes.status === 'fulfilled' && Array.isArray(colRes.value.data)
          ? colRes.value.data
          : [],
      items:
        evtRes.status === 'fulfilled' && Array.isArray(evtRes.value.data)
          ? evtRes.value.data
          : [],
      stages:
        stgRes.status === 'fulfilled' && Array.isArray(stgRes.value.data)
          ? stgRes.value.data
          : [],
      schedules:
        schRes.status === 'fulfilled' && Array.isArray(schRes.value.data)
          ? schRes.value.data
          : [],
      results: Array.from(dedupedMap.values()),
      pointsMatrix:
        pmRes.status === 'fulfilled' && Array.isArray(pmRes.value.data)
          ? pmRes.value.data
          : [],
      announcements:
        annRes.status === 'fulfilled' && Array.isArray(annRes.value.data)
          ? annRes.value.data
          : [],
    };
  },
  ['public-snapshot-v1'],
  { revalidate: 15, tags: ['public-snapshot'] }
);

export async function GET() {
  try {
    const data = await getCachedPublicSnapshot();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=60',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load public snapshot';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
