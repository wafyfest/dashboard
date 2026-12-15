import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();

  let query = auth.admin
    .from('students_cache')
    .select(
      'cicno, student_name, college_name, aff_no, is_performer, is_banned, streak_days, fan_points_contributed'
    )
    .order('fan_points_contributed', { ascending: false })
    .limit(30);

  if (q) {
    query = query.or(
      `cicno.ilike.%${q}%,student_name.ilike.%${q}%,aff_no.ilike.%${q}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ students: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const cicno = String(body?.cicno || '').trim();
    const action = String(body?.action || '').trim();

    if (!cicno) {
      return NextResponse.json({ error: 'cicno is required.' }, { status: 400 });
    }

    if (action === 'toggle_performer') {
      const val = Boolean(body?.value);
      const { error } = await auth.admin
        .from('students_cache')
        .update({ is_performer: val })
        .eq('cicno', cicno);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else if (action === 'toggle_ban') {
      const val = Boolean(body?.value);
      const { error } = await auth.admin
        .from('students_cache')
        .update({ is_banned: val })
        .eq('cicno', cicno);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else if (action === 'bonus_points') {
      const pts = Math.max(-500, Math.min(500, Math.floor(Number(body?.points || 25))));
      const { error } = await auth.admin.rpc('add_student_fan_points', {
        p_cicno: cicno,
        p_points: pts,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
      return NextResponse.json({ error: 'Invalid student action.' }, { status: 400 });
    }

    revalidateTag('fest-mood-fan-cup', 'max');
    revalidateTag('fest-mood-feed', 'max');
    revalidateTag('fest-mood-stories', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Student update failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
