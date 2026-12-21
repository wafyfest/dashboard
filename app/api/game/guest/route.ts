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
    const existingId = String(body?.guest_id || '').trim().toUpperCase();
    const guestId =
      existingId && existingId.startsWith('GUEST-')
        ? existingId
        : `GUEST-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;

    const name = String(body?.name || '').trim().slice(0, 60);
    const playerType = ['student', 'teacher', 'common'].includes(
      String(body?.player_type || '').toLowerCase()
    )
      ? String(body.player_type).toLowerCase()
      : 'common';
    const orgOrPlace = String(body?.org_or_place || '').trim().slice(0, 100);

    if (!name || !orgOrPlace) {
      return NextResponse.json(
        { error: 'Please enter your name and college/school/place.' },
        { status: 400 }
      );
    }

    const { data: existing } = await db
      .from('game_scores')
      .select(
        'cicno, student_name, college_name, aff_no, player_type, photo_url, high_score, words_completed, current_word_index, current_letter_index'
      )
      .eq('cicno', guestId)
      .maybeSingle();

    if (existing) {
      await db
        .from('game_scores')
        .update({
          student_name: name,
          college_name: orgOrPlace,
          player_type: playerType,
          updated_at: new Date().toISOString(),
        })
        .eq('cicno', guestId);
    } else {
      const { error: insErr } = await db.from('game_scores').insert({
        cicno: guestId,
        student_name: name,
        college_name: orgOrPlace,
        aff_no: 'GUEST',
        player_type: playerType,
        high_score: 0,
        words_completed: 0,
        current_word_index: 0,
        current_letter_index: 0,
        total_runs: 0,
      });
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      ok: true,
      student: {
        cicno: guestId,
        student_name: name,
        college_name: orgOrPlace,
        aff_no: 'GUEST',
        player_type: playerType,
      },
      progress: existing || {
        high_score: 0,
        words_completed: 0,
        current_word_index: 0,
        current_letter_index: 0,
        photo_url: null,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save guest profile';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
