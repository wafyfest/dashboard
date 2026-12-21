import { NextRequest, NextResponse } from 'next/server';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BUCKET = 'fest-stories';

export async function POST(req: NextRequest) {
  const db = getGameSupabaseAdmin();
  if (!db) {
    return NextResponse.json(
      { error: 'Secondary Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const cicno = String(formData.get('cicno') || '').trim().toUpperCase();

    if (!file || !cicno) {
      return NextResponse.json(
        { error: 'file and cicno are required.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const storagePath = `game-top3/${cicno.replace(/[^A-Z0-9_-]/g, '')}.webp`;

    const { error: uploadErr } = await db.storage
      .from(BUCKET)
      .upload(storagePath, bytes, {
        contentType: file.type || 'image/webp',
        upsert: true,
      });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 500 });
    }

    const { data: pubData } = db.storage.from(BUCKET).getPublicUrl(storagePath);
    const photoUrl = `${pubData.publicUrl}?t=${Date.now()}`;

    const { error: updErr } = await db
      .from('game_scores')
      .update({ photo_url: photoUrl, updated_at: new Date().toISOString() })
      .eq('cicno', cicno);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    const { data: rawLb } = await db
      .from('game_scores')
      .select(
        'cicno, student_name, college_name, aff_no, player_type, photo_url, high_score, words_completed'
      )
      .order('high_score', { ascending: false })
      .order('words_completed', { ascending: false })
      .limit(20);

    const leaderboard = (rawLb || []).map((row, idx) => ({
      ...row,
      rank: idx + 1,
      photo_url: idx < 3 ? row.photo_url || null : null,
    }));

    return NextResponse.json({ ok: true, photo_url: photoUrl, leaderboard });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to upload photo';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
