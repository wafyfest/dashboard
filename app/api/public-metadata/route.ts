import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

function getPublicSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  const key =
    serviceKey && serviceKey !== 'your-service-role-key' ? serviceKey : anonKey;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const getCachedPublicMetadata = unstable_cache(
  async () => {
    const supabase = getPublicSupabase();
    if (!supabase) {
      return { festSettings: null, colleges: [], items: [] };
    }

    const [festRes, colRes, evtRes] = await Promise.allSettled([
      supabase.from('fest_settings').select('*').limit(1).maybeSingle(),
      supabase
        .from('colleges')
        .select('id, affl_no, name, short_name, type, place')
        .order('affl_no', { ascending: true }),
      supabase
        .from('events')
        .select('item_id, item_code, name_eng, category, phase, mode, is_screening, is_submission, screening_no_link')
        .order('item_code', { ascending: true }),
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

    const colleges =
      colRes.status === 'fulfilled' && Array.isArray(colRes.value.data)
        ? colRes.value.data
        : [];
    const items =
      evtRes.status === 'fulfilled' && Array.isArray(evtRes.value.data)
        ? evtRes.value.data
        : [];

    return { festSettings, colleges, items };
  },
  ['public-metadata-v1'],
  { revalidate: 60, tags: ['public-metadata'] }
);

export async function GET() {
  try {
    const data = await getCachedPublicMetadata();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load public metadata';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
