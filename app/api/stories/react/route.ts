import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const storyId = String(body?.storyId || '').trim();
    const type = body?.type === 'clap' ? 'clap' : 'fire';

    if (!storyId) {
      return NextResponse.json({ error: 'Missing storyId' }, { status: 400 });
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: true, demoMode: true });
    }

    const { error } = await admin.rpc('increment_story_reaction', {
      p_story_id: storyId,
      p_type: type,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-stories', 'max');
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to react to story';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
