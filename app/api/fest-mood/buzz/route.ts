import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { DEMO_STUDENTS } from '@/lib/festMoodDemo';
import { checkCooldown } from '@/lib/festMoodRateLimit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cicno = String(body?.cicno || '').trim();
    const content = String(body?.content || '').trim();
    const isAnonymous = Boolean(body?.is_anonymous);
    const targetAffNo = String(body?.target_aff_no || '')
      .replace(/^AFF-/i, '')
      .trim() || null;

    if (!cicno || !content) {
      return NextResponse.json({ error: 'CIC No. and buzz message are required.' }, { status: 400 });
    }
    if (content.length > 180) {
      return NextResponse.json({ error: 'Buzz must be 180 characters or fewer.' }, { status: 400 });
    }

    const rl = checkCooldown(`buzz:${cicno.toUpperCase()}`, 20_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Easy there! Please wait ${rl.retryAfterSec}s before posting again.` },
        { status: 429 }
      );
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      const demo =
        DEMO_STUDENTS.find((s) => s.cicno.toLowerCase() === cicno.toLowerCase()) ||
        DEMO_STUDENTS[0];
      return NextResponse.json({
        demoMode: true,
        pendingApproval: isAnonymous,
        buzz: {
          id: `demo-buzz-${Date.now()}`,
          cicno: isAnonymous ? '' : demo.cicno,
          student_name: isAnonymous ? 'Anonymous Wafy Student' : demo.student_name,
          college_name: isAnonymous ? 'Campus Whisper' : demo.college_name,
          aff_no: demo.aff_no,
          content,
          likes_count: 1,
          created_at: new Date().toISOString(),
          is_anonymous: isAnonymous,
          is_approved: !isAnonymous,
          target_aff_no: targetAffNo,
        },
      });
    }

    const { data: student, error: studentErr } = await admin
      .from('students_cache')
      .select('cicno, student_name, college_name, aff_no, drive_file_id, is_banned')
      .ilike('cicno', cicno)
      .maybeSingle();

    if (studentErr || !student) {
      return NextResponse.json({ error: `CIC No. "${cicno}" not found.` }, { status: 404 });
    }
    if (student.is_banned) {
      return NextResponse.json(
        { error: 'Posting is temporarily disabled for this CIC No.' },
        { status: 403 }
      );
    }

    // Rate-limit anonymous shoutouts to max 2 per cicno per rolling 24 hours
    if (isAnonymous) {
      const sinceIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count } = await admin
        .from('campus_buzz')
        .select('id', { count: 'exact', head: true })
        .eq('cicno', student.cicno)
        .eq('is_anonymous', true)
        .gte('created_at', sinceIso);

      if ((count ?? 0) >= 2) {
        return NextResponse.json(
          { error: 'Daily limit reached (max 2 anonymous shoutouts per 24 hours).' },
          { status: 429 }
        );
      }
    }

    const { data: inserted, error: insertErr } = await admin
      .from('campus_buzz')
      .insert({
        cicno: student.cicno,
        student_name: student.student_name,
        college_name: student.college_name,
        aff_no: student.aff_no,
        content,
        is_anonymous: isAnonymous,
        is_approved: !isAnonymous,
        target_aff_no: targetAffNo,
      })
      .select('*')
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    if (!isAnonymous) {
      try {
        await admin.rpc('add_student_fan_points', {
          p_cicno: student.cicno,
          p_points: 10,
        });
      } catch {
        // Ignore if Phase 3 RPC not yet run
      }
    }

    revalidateTag('fest-mood-feed', 'max');
    revalidateTag('fest-mood-fan-cup', 'max');

    return NextResponse.json({
      pendingApproval: isAnonymous,
      buzz: isAnonymous
        ? null
        : {
            ...inserted,
            drive_file_id: student.drive_file_id ?? null,
          },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to post buzz';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const buzzId = String(body?.buzzId || '').trim();
    if (!buzzId) {
      return NextResponse.json({ error: 'Missing buzzId' }, { status: 400 });
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      return NextResponse.json({ ok: true, demoMode: true });
    }

    const { data, error } = await admin.rpc('increment_buzz_like', {
      p_buzz_id: buzzId,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-feed', 'max');
    return NextResponse.json({ ok: true, likes_count: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to like buzz';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
