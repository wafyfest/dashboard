import React from 'react';
import { createClient } from '@supabase/supabase-js';
import type { College, LeaderboardEntry } from '@/lib/types/fest';
import { HomeClient } from '@/components/fest/sunlit/HomeClient';

export const revalidate = 60;

async function getInitialStandings(): Promise<LeaderboardEntry[]> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    const supabaseKey =
      serviceRoleKey && serviceRoleKey !== 'your-service-role-key'
        ? serviceRoleKey
        : publicKey;

    if (!supabaseUrl || !supabaseKey) return [];

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const rpcRes = await supabase.rpc('get_fest_leaderboard');
    let rows = !rpcRes.error && Array.isArray(rpcRes.data) ? rpcRes.data : null;

    if (!rows || rows.length === 0) {
      const viewRes = await supabase
        .from('fest_leaderboard')
        .select('*')
        .order('rank', { ascending: true })
        .limit(3);
      if (!viewRes.error && Array.isArray(viewRes.data)) {
        rows = viewRes.data;
      }
    }

    if (!rows) return [];

    return rows.slice(0, 3).map((row: Record<string, unknown>) => ({
      rank: Number(row.rank),
      college: {
        id: (row.college_id as string) || `col-${row.affl_no}`,
        affl_no: Number(row.affl_no),
        affiliation_no: String(row.affl_no),
        name: (row.college_name as string) || '',
        short_name: (row.college_short_name as string) || '',
        code: (row.college_short_name as string) || '',
        type: ((row.college_type as string) || 'wafy') as College['type'],
        place: (row.place as string) || (row.college_place as string) || undefined,
        st_foundation: 0,
        st_thamheediya: 0,
        st_aliya: 0,
        manual_lock_override: false,
      } as College,
      points: Number(row.points) || 0,
      gold: Number(row.gold) || 0,
      silver: Number(row.silver) || 0,
      bronze: Number(row.bronze) || 0,
      total_medals: Number(row.total_medals) || 0,
    }));
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const initialStandings = await getInitialStandings();
  return <HomeClient initialStandings={initialStandings} />;
}
