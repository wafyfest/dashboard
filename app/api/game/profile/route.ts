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

  const [leaderboardRes, studentRes, scoreRes] = await Promise.all([
    db
      .from('game_scores')
      .select('cicno, student_name, college_name, aff_no, high_score, words_completed')
      .order('high_score', { ascending: false })
      .order('words_completed', { ascending: false })
      .limit(20),
    cicno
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
            'high_score, words_completed, current_word_index, current_letter_index, total_runs'
          )
          .eq('cicno', cicno)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (cicno && !studentRes.data) {
    return NextResponse.json(
      { error: `CIC "${cicno}" not found in Wafy student records.` },
      { status: 404 }
    );
  }

  const leaderboard = leaderboardRes.data || [];
  const myHighScore = Number(scoreRes.data?.high_score || 0);

  // Next high score target: the closest score strictly higher than myHighScore
  const higherEntries = leaderboard
    .filter((r) => Number(r.high_score) > myHighScore)
    .sort((a, b) => Number(a.high_score) - Number(b.high_score));

  const nextEntry = higherEntries[0] || null;
  const nextTarget = nextEntry
    ? Number(nextEntry.high_score)
    : myHighScore > 0
    ? myHighScore + 500
    : leaderboard.length > 0
    ? Number(leaderboard[leaderboard.length - 1].high_score)
    : 500;

  const nextTargetHolder = nextEntry
    ? {
        student_name: String(nextEntry.student_name),
        college_name: String(nextEntry.college_name),
      }
    : null;

  return NextResponse.json({
    student: studentRes.data || null,
    progress: scoreRes.data || {
      high_score: 0,
      words_completed: 0,
      current_word_index: 0,
      current_letter_index: 0,
      total_runs: 0,
    },
    nextTarget,
    nextTargetHolder,
    leaderboard,
  });
}
