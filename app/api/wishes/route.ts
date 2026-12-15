import { NextRequest, NextResponse } from 'next/server';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ wishes: [] });
    }

    const { data, error } = await admin
      .from('fest_wishes')
      .select('id, author, campus, message, created_at')
      .order('created_at', { ascending: false })
      .limit(16);

    if (error) {
      return NextResponse.json({ wishes: [] });
    }

    return NextResponse.json(
      { wishes: data || [] },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20',
        },
      }
    );
  } catch {
    return NextResponse.json({ wishes: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const author = String(body?.author || '').trim().slice(0, 32) || 'Well-wisher';
    const campus = String(body?.campus || '').trim().slice(0, 32) || 'Wafy Community';
    const message = String(body?.message || '').trim();

    if (!message) {
      return NextResponse.json({ error: 'Please write a wish or dua.' }, { status: 400 });
    }
    if (message.length > 160) {
      return NextResponse.json(
        { error: 'Message must be 160 characters or fewer.' },
        { status: 400 }
      );
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: 'Database is not configured yet.' },
        { status: 503 }
      );
    }

    const { data, error } = await admin
      .from('fest_wishes')
      .insert({ author, campus, message })
      .select('id, author, campus, message, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ wish: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save wish';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
