import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  const nowIso = new Date().toISOString();

  const [activeRes, expiredCountRes] = await Promise.all([
    auth.admin
      .from('college_stories')
      .select(
        'id, cicno, student_name, college_name, aff_no, media_type, image_url, caption_or_text, bg_gradient, reactions_fire, reactions_clap, is_featured, created_at, expires_at'
      )
      .eq('is_hidden', false)
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(120),
    auth.admin
      .from('college_stories')
      .select('id', { count: 'exact', head: true })
      .lt('expires_at', nowIso),
  ]);

  if (activeRes.error) {
    return NextResponse.json({ error: activeRes.error.message }, { status: 500 });
  }

  return NextResponse.json({
    activeStories: activeRes.data || [],
    expiredCount: expiredCountRes.count ?? 0,
  });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    const action = String(body?.action || '').trim();

    if (!id || !['hide', 'feature', 'unfeature'].includes(action)) {
      return NextResponse.json({ error: 'Invalid story action.' }, { status: 400 });
    }

    const updatePayload =
      action === 'hide'
        ? { is_hidden: true }
        : { is_featured: action === 'feature' };

    const { error } = await auth.admin
      .from('college_stories')
      .update(updatePayload)
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-stories', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Story update failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
