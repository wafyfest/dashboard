import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_KEYS = new Set([
  'max_daily_stories',
  'pinned_prompt',
  'fest_mood_enabled',
]);

export async function GET(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.admin
    .from('fest_settings')
    .select('key, value, updated_at');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const map: Record<string, string> = {};
  for (const row of data || []) {
    map[row.key] = row.value;
  }

  return NextResponse.json({
    settings: {
      max_daily_stories: map.max_daily_stories || '5',
      pinned_prompt:
        map.pinned_prompt || 'Drop your best 5-word hype for your college! 🔥',
      fest_mood_enabled: map.fest_mood_enabled || 'true',
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const key = String(body?.key || '').trim();
    const value = String(body?.value ?? '').trim();

    if (!ALLOWED_KEYS.has(key) || !value) {
      return NextResponse.json({ error: 'Invalid setting key or value.' }, { status: 400 });
    }

    const { error } = await auth.admin
      .from('fest_settings')
      .upsert(
        {
          key,
          value,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-feed', 'max');
    revalidateTag('fest-mood-stories', 'max');
    return NextResponse.json({ ok: true, key, value });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save setting';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
