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

    let playerName = String(body?.student_name || '').trim();
    let collegeName = String(body?.college_name || '').trim();
    let affNo = String(body?.aff_no || 'GUEST').trim();
    let playerType = String(body?.player_type || 'cic').trim();

    if (!cicno.startsWith('GUEST-')) {
      const { data: student } = await db
        .from('students_cache')
        .select('cicno, student_name, college_name, aff_no')
        .eq('cicno', cicno)
        .maybeSingle();

      if (!student) {
        return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
      }
      playerName = student.student_name;
      collegeName = student.college_name;
      affNo = student.aff_no;
      playerType = 'cic';
    } else if (!playerName || !collegeName) {
      const { data: guestRow } = await db
        .from('game_scores')
        .select('student_name, college_name, aff_no, player_type')
        .eq('cicno', cicno)
        .maybeSingle();
      if (guestRow) {
        playerName = guestRow.student_name;
        collegeName = guestRow.college_name;
        affNo = guestRow.aff_no || 'GUEST';
        playerType = guestRow.player_type || 'common';
      }
    }

    const { data: rpcData, error: rpcErr } = await db.rpc('upsert_game_progress', {
      p_cicno: cicno,
      p_student_name: playerName || 'Runner',
      p_college_name: collegeName || 'Guest',
      p_aff_no: affNo,
      p_score: score,
      p_words_completed: wordsCompleted,
      p_current_word_index: currentWordIndex,
      p_current_letter_index: currentLetterIndex,
      p_player_type: playerType,
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 500 });
    }

    const { data: rawLeaderboard } = await db
      .from('game_scores')
      .select(
        'cicno, student_name, college_name, aff_no, player_type, photo_url, high_score, words_completed'
      )
      .order('high_score', { ascending: false })
      .order('words_completed', { ascending: false })
      .limit(20);

    const savedRow = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    const best = Number(savedRow?.high_score ?? score);
    const lbRaw = rawLeaderboard || [];
    const myIdx = lbRaw.findIndex((r) => r.cicno === cicno);
    const myRank = myIdx >= 0 ? myIdx + 1 : null;
    const myHasPhoto = myIdx >= 0 ? Boolean(lbRaw[myIdx].photo_url) : false;

    const leaderboard = lbRaw.map((row, idx) => ({
      ...row,
      rank: idx + 1,
      photo_url: idx < 3 ? row.photo_url || null : null,
    }));

    return NextResponse.json({
      ok: true,
      high_score: best,
      words_completed: Number(savedRow?.words_completed ?? wordsCompleted),
      myRank,
      needsPhoto: Boolean(myRank && myRank <= 3 && !myHasPhoto),
      topLeader: leaderboard[0] || null,
      leaderboard,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save game score';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
