import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.admin
    .from('stage_cheers')
    .select('aff_no, college_name, cheer_count, updated_at')
    .order('cheer_count', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ cheers: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const affNo = String(body?.aff_no || '').trim();
    const collegeName = String(body?.college_name || '').trim() || `Campus AFF-${affNo}`;
    const action = body?.action === 'reset' ? 'reset' : 'bonus';
    const delta = Number(body?.delta || 0);

    if (!affNo) {
      return NextResponse.json({ error: 'aff_no is required.' }, { status: 400 });
    }

    if (action === 'reset') {
      const { error } = await auth.admin
        .from('stage_cheers')
        .upsert(
          {
            aff_no: affNo,
            college_name: collegeName,
            cheer_count: 0,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'aff_no' }
        );
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
      const { error } = await auth.admin.rpc('increment_stage_cheer', {
        p_aff_no: affNo,
        p_college_name: collegeName,
        p_delta: Math.max(1, Math.floor(delta || 50)),
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-feed', 'max');
    revalidateTag('fest-mood-fan-cup', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to adjust cheers';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
