import { NextRequest, NextResponse } from 'next/server';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const db = getGameSupabaseAdmin();
  if (!db) {
    return NextResponse.json(
      { error: 'Secondary Supabase is not configured.' },
      { status: 503 }
    );
  }

  const cicno = String(req.nextUrl.searchParams.get('cicno') || '')
    .trim()
    .toUpperCase();
  const isGuestLookup = cicno.startsWith('GUEST-');

  const [leaderboardRes, studentRes, scoreRes] = await Promise.all([
    db
      .from('game_scores')
      .select(
        'cicno, student_name, college_name, aff_no, player_type, photo_url, high_score, words_completed'
      )
      .order('high_score', { ascending: false })
      .order('words_completed', { ascending: false })
      .limit(20),
    cicno && !isGuestLookup
      ? db
          .from('students_cache')
          .select('cicno, student_name, college_name, aff_no')
          .eq('cicno', cicno)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    cicno
      ? db
          .from('game_scores')
          .select(
            'cicno, student_name, college_name, aff_no, player_type, photo_url, high_score, words_completed, current_word_index, current_letter_index, total_runs'
          )
          .eq('cicno', cicno)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (cicno && !isGuestLookup && !studentRes.data) {
    return NextResponse.json(
      { error: `CIC "${cicno}" not found in Wafy student records.` },
      { status: 404 }
    );
  }

  const rawLeaderboard = leaderboardRes.data || [];
  // Only Top 3 ranks show photo_url; rank 4+ hides photo_url
  const leaderboard = rawLeaderboard.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    photo_url: idx < 3 ? row.photo_url || null : null,
  }));

  const playerProfile = isGuestLookup
    ? scoreRes.data
      ? {
          cicno: scoreRes.data.cicno,
          student_name: scoreRes.data.student_name,
          college_name: scoreRes.data.college_name,
          aff_no: scoreRes.data.aff_no || 'GUEST',
          player_type: scoreRes.data.player_type || 'common',
        }
      : null
    : studentRes.data
    ? { ...studentRes.data, player_type: 'cic' }
    : null;

  return NextResponse.json({
    student: playerProfile,
    progress: scoreRes.data || {
      high_score: 0,
      words_completed: 0,
      current_word_index: 0,
      current_letter_index: 0,
      total_runs: 0,
      photo_url: null,
    },
    hasPhoto: Boolean(scoreRes.data?.photo_url),
    topLeader: leaderboard[0] || null,
    leaderboard,
  });
}
