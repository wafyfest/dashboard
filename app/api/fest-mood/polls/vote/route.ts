import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const pollId = String(body?.poll_id || '').trim();
    const optionId = String(body?.option_id || '').trim();
    const cicno = String(body?.cicno || '').trim();

    if (!pollId || !optionId || !cicno) {
      return NextResponse.json(
        { error: 'poll_id, option_id, and cicno are required to vote.' },
        { status: 400 }
      );
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: true, demoMode: true });
    }

    const { data: student } = await admin
      .from('students_cache')
      .select('cicno')
      .ilike('cicno', cicno)
      .maybeSingle();

    if (!student) {
      return NextResponse.json({ error: `CIC No. "${cicno}" not found.` }, { status: 404 });
    }

    const { error } = await admin.from('poll_votes').insert({
      poll_id: pollId,
      cicno: student.cicno,
      option_id: optionId,
    });

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'You have already voted in this poll.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    try {
      await admin.rpc('add_student_fan_points', {
        p_cicno: student.cicno,
        p_points: 5,
      });
    } catch {
      // Ignore if Phase 3 RPC not yet run
    }

    revalidateTag('fest-mood-feed', 'max');
    revalidateTag('fest-mood-fan-cup', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to submit vote';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
