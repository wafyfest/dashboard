import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { checkCooldown } from '@/lib/festMoodRateLimit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const affNo = String(body?.aff_no || '').trim();
    let collegeName = String(body?.college_name || '').trim();
    const rawDelta = Number(body?.delta ?? 1);
    const delta = Math.max(1, Math.min(50, Math.floor(Number.isFinite(rawDelta) ? rawDelta : 1)));

    if (!affNo) {
      return NextResponse.json({ error: 'Missing aff_no' }, { status: 400 });
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
    const rl = checkCooldown(`cheer:${ip}:${affNo}`, 3000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Please wait ${rl.retryAfterSec}s before cheering again.` },
        { status: 429 }
      );
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: true, demoMode: true, cheer_count: delta });
    }

    if (!collegeName || /^Campus AFF-/i.test(collegeName)) {
      const { data: col } = await admin
        .from('college_fan_cup')
        .select('college_name')
        .eq('aff_no', affNo)
        .maybeSingle();
      if (col?.college_name) {
        collegeName = String(col.college_name).trim();
      } else {
        collegeName = `Campus AFF-${affNo}`;
      }
    }

    const { data, error } = await admin.rpc('increment_stage_cheer', {
      p_aff_no: affNo,
      p_college_name: collegeName,
      p_delta: delta,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-feed', 'max');
    return NextResponse.json({ ok: true, cheer_count: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to record cheers';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
