import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireServerRole } from '@/lib/serverAuth';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(['admin', 'convenor']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const targetType = body?.type === 'story' ? 'story' : 'buzz';
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: true, demoMode: true });
    }

    const table = targetType === 'story' ? 'college_stories' : 'campus_buzz';
    const { error } = await admin
      .from(table)
      .update({ is_hidden: true })
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-stories', 'max');
    revalidateTag('fest-mood-feed', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Moderation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
