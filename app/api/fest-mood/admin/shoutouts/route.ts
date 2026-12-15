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

  const pendingQuery = auth.admin
    .from('campus_buzz')
    .select('id, cicno, student_name, aff_no, college_name, content, target_aff_no, created_at')
    .eq('is_anonymous', true)
    .eq('is_approved', false)
    .eq('is_hidden', false)
    .order('created_at', { ascending: false })
    .limit(50);

  let approvedQuery = auth.admin
    .from('campus_buzz')
    .select(
      'id, cicno, student_name, aff_no, college_name, content, likes_count, is_anonymous, is_pinned, target_aff_no, created_at'
    )
    .eq('is_hidden', false)
    .eq('is_approved', true)
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(40);

  if (q) {
    approvedQuery = approvedQuery.or(
      `cicno.ilike.%${q}%,aff_no.ilike.%${q}%,student_name.ilike.%${q}%,content.ilike.%${q}%`
    );
  }

  const [pendingRes, approvedRes] = await Promise.all([pendingQuery, approvedQuery]);

  if (pendingRes.error) {
    return NextResponse.json({ error: pendingRes.error.message }, { status: 500 });
  }
  if (approvedRes.error) {
    return NextResponse.json({ error: approvedRes.error.message }, { status: 500 });
  }

  return NextResponse.json({
    pending: pendingRes.data || [],
    approved: approvedRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    const action = String(body?.action || '').trim();

    if (!id || !['approve', 'reject', 'hide', 'pin', 'unpin'].includes(action)) {
      return NextResponse.json({ error: 'Invalid moderation action.' }, { status: 400 });
    }

    if (action === 'approve') {
      const { data: row, error } = await auth.admin
        .from('campus_buzz')
        .update({ is_approved: true })
        .eq('id', id)
        .select('cicno')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (row?.cicno) {
        try {
          await auth.admin.rpc('add_student_fan_points', {
            p_cicno: row.cicno,
            p_points: 10,
          });
        } catch {
          // Ignore if RPC not yet applied
        }
      }
    } else if (action === 'reject' || action === 'hide') {
      const { error } = await auth.admin
        .from('campus_buzz')
        .update({ is_hidden: true })
        .eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else if (action === 'pin' || action === 'unpin') {
      const { error } = await auth.admin
        .from('campus_buzz')
        .update({ is_pinned: action === 'pin' })
        .eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-feed', 'max');
    revalidateTag('fest-mood-fan-cup', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Moderation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
