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
    const itemId = Number(body?.item_id || 0);
    const cicNo = String(body?.cic_no || '').trim().toUpperCase();
    const chestNo = body?.chest_no ? String(body.chest_no).trim() : null;
    const studentName = String(body?.student_name || 'Participant').trim();
    const collegeAfflNo = Number(body?.college_affl_no || 0);
    const collegeName = String(body?.college_name || `AFF-${collegeAfflNo}`).trim();

    if (!itemId || !cicNo) {
      return NextResponse.json(
        { error: 'item_id and cic_no are required.' },
        { status: 400 }
      );
    }

    const { data, error } = await db.rpc('increment_participant_cheer', {
      p_item_id: itemId,
      p_cic_no: cicNo,
      p_chest_no: chestNo,
      p_student_name: studentName,
      p_college_affl_no: collegeAfflNo,
      p_college_name: collegeName,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, cheer_count: Number(data || 1) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to record cheer';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
