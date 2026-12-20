import { NextRequest, NextResponse } from 'next/server';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const db = getGameSupabaseAdmin();
  if (!db) {
    return NextResponse.json(
      { error: 'Secondary Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const cicno = String(body?.cicno || '').trim().toUpperCase();
    const score = Math.max(0, Math.floor(Number(body?.score || 0)));
    const wordsCompleted = Math.max(0, Math.floor(Number(body?.words_completed || 0)));
    const currentWordIndex = Math.max(
      0,
      Math.floor(Number(body?.current_word_index || 0))
    );
    const currentLetterIndex = Math.max(
      0,
      Math.floor(Number(body?.current_letter_index || 0))
    );

    if (!cicno) {
      return NextResponse.json({ error: 'cicno is required.' }, { status: 400 });
    }

    const { data: student } = await db
      .from('students_cache')
      .select('cicno, student_name, college_name, aff_no')
      .eq('cicno', cicno)
      .maybeSingle();

    if (!student) {
      return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
    }

    const { data: rpcData, error: rpcErr } = await db.rpc('upsert_game_progress', {
      p_cicno: student.cicno,
      p_student_name: student.student_name,
      p_college_name: student.college_name,
      p_aff_no: student.aff_no,
      p_score: score,
      p_words_completed: wordsCompleted,
      p_current_word_index: currentWordIndex,
      p_current_letter_index: currentLetterIndex,
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 500 });
    }

    const { data: leaderboard } = await db
      .from('game_scores')
      .select('cicno, student_name, college_name, aff_no, high_score, words_completed')
      .order('high_score', { ascending: false })
      .order('words_completed', { ascending: false })
      .limit(20);

    const savedRow = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    const best = Number(savedRow?.high_score ?? score);
    const lb = leaderboard || [];
    const nextEntry =
      lb
        .filter((r) => Number(r.high_score) > best)
        .sort((a, b) => Number(a.high_score) - Number(b.high_score))[0] || null;

    return NextResponse.json({
      ok: true,
      high_score: best,
      words_completed: Number(savedRow?.words_completed ?? wordsCompleted),
      nextTarget: nextEntry ? Number(nextEntry.high_score) : best + 500,
      nextTargetHolder: nextEntry
        ? {
            student_name: String(nextEntry.student_name),
            college_name: String(nextEntry.college_name),
          }
        : null,
      leaderboard: lb,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save game score';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
