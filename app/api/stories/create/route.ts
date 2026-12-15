import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { MAX_DAILY_STORIES } from '@/lib/festMoodUtils';
import { DEMO_STUDENTS } from '@/lib/festMoodDemo';
import { checkCooldown } from '@/lib/festMoodRateLimit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';
    let cicno = '';
    let mediaType: 'image' | 'text' = 'text';
    let captionOrText = '';
    let bgGradient = '';
    let imageFile: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      cicno = String(form.get('cicno') || '').trim();
      mediaType = (String(form.get('media_type') || 'image') as 'image' | 'text');
      captionOrText = String(form.get('caption_or_text') || '').trim();
      bgGradient = String(form.get('bg_gradient') || '').trim();
      const fileEntry = form.get('file');
      if (fileEntry instanceof File) {
        imageFile = fileEntry;
      }
    } else {
      const body = await req.json();
      cicno = String(body?.cicno || '').trim();
      mediaType = body?.media_type === 'image' ? 'image' : 'text';
      captionOrText = String(body?.caption_or_text || '').trim();
      bgGradient = String(body?.bg_gradient || '').trim();
    }

    if (!cicno) {
      return NextResponse.json({ error: 'Student CIC No. is required.' }, { status: 400 });
    }

    const rl = checkCooldown(`story:${cicno.toUpperCase()}`, 15_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Please wait ${rl.retryAfterSec}s before uploading another story.` },
        { status: 429 }
      );
    }

    if (mediaType === 'text' && !captionOrText) {
      return NextResponse.json({ error: 'Please write text for your Hype Card.' }, { status: 400 });
    }

    if (mediaType === 'image' && !imageFile) {
      return NextResponse.json({ error: 'Image file is required for photo stories.' }, { status: 400 });
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      // Demo fallback when secondary Supabase env vars are not yet populated
      const demoStudent =
        DEMO_STUDENTS.find((s) => s.cicno.toLowerCase() === cicno.toLowerCase()) ||
        DEMO_STUDENTS[0];
      return NextResponse.json({
        demoMode: true,
        remainingQuota: MAX_DAILY_STORIES - 1,
        story: {
          id: `demo-story-${Date.now()}`,
          cicno: demoStudent.cicno,
          student_name: demoStudent.student_name,
          college_name: demoStudent.college_name,
          aff_no: demoStudent.aff_no,
          media_type: mediaType,
          image_url: null,
          caption_or_text: captionOrText || 'Live from Wafy Arts Fest 2026!',
          bg_gradient: bgGradient || 'linear-gradient(135deg, #FF512F 0%, #F09819 100%)',
          reactions_fire: 0,
          reactions_clap: 0,
          created_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        },
      });
    }

    // 1. Verify student in students_cache + dynamic max_daily_stories setting
    const [studentRes, settingRes] = await Promise.all([
      admin
        .from('students_cache')
        .select('cicno, student_name, college_name, aff_no, drive_file_id, is_banned')
        .ilike('cicno', cicno)
        .maybeSingle(),
      admin
        .from('fest_settings')
        .select('value')
        .eq('key', 'max_daily_stories')
        .maybeSingle(),
    ]);

    const student = studentRes.data;
    if (studentRes.error || !student) {
      return NextResponse.json(
        { error: `CIC No. "${cicno}" was not found in the Fest Mood student directory.` },
        { status: 404 }
      );
    }
    if (student.is_banned) {
      return NextResponse.json(
        { error: 'Posting is temporarily disabled for this CIC No.' },
        { status: 403 }
      );
    }

    const dynamicLimit = Math.max(
      1,
      Number(settingRes.data?.value) || MAX_DAILY_STORIES
    );

    // 2. Enforce rolling 24-hour daily story quota
    const sinceIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count, error: countErr } = await admin
      .from('college_stories')
      .select('id', { count: 'exact', head: true })
      .eq('cicno', student.cicno)
      .gte('created_at', sinceIso);

    if (countErr) {
      return NextResponse.json({ error: countErr.message }, { status: 500 });
    }

    const usedCount = count ?? 0;
    if (usedCount >= dynamicLimit) {
      return NextResponse.json(
        {
          error: `Daily limit reached (${dynamicLimit}/${dynamicLimit} stories in 24h). Try again later!`,
          remainingQuota: 0,
        },
        { status: 429 }
      );
    }

    // 3. Upload WebP image to fest-stories bucket if media_type === 'image'
    let imageUrl: string | null = null;
    let storagePath: string | null = null;

    if (mediaType === 'image' && imageFile) {
      const arrayBuf = await imageFile.arrayBuffer();
      if (arrayBuf.byteLength > 512 * 1024) {
        return NextResponse.json(
          { error: 'Compressed image exceeds 512 KB limit.' },
          { status: 413 }
        );
      }

      const fileName = `${student.aff_no}/${student.cicno}-${Date.now()}.webp`;
      const { error: uploadErr } = await admin.storage
        .from('fest-stories')
        .upload(fileName, Buffer.from(arrayBuf), {
          contentType: imageFile.type || 'image/webp',
          upsert: false,
        });

      if (uploadErr) {
        return NextResponse.json({ error: uploadErr.message }, { status: 500 });
      }

      const { data: publicUrlData } = admin.storage
        .from('fest-stories')
        .getPublicUrl(fileName);

      storagePath = fileName;
      imageUrl = publicUrlData.publicUrl;
    }

    // 4. Insert story row
    const { data: inserted, error: insertErr } = await admin
      .from('college_stories')
      .insert({
        cicno: student.cicno,
        student_name: student.student_name,
        college_name: student.college_name,
        aff_no: student.aff_no,
        media_type: mediaType,
        image_url: imageUrl,
        storage_path: storagePath,
        caption_or_text: captionOrText.slice(0, 220) || null,
        bg_gradient: mediaType === 'text' ? bgGradient || 'linear-gradient(135deg, #FF512F 0%, #F09819 100%)' : null,
      })
      .select('*')
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    try {
      await admin.rpc('add_student_fan_points', {
        p_cicno: student.cicno,
        p_points: 15,
      });
    } catch {
      // Ignore if Phase 3 RPC not yet run
    }

    revalidateTag('fest-mood-stories', 'max');
    revalidateTag('fest-mood-fan-cup', 'max');

    return NextResponse.json({
      story: {
        ...inserted,
        drive_file_id: student.drive_file_id ?? null,
      },
      remainingQuota: Math.max(0, dynamicLimit - (usedCount + 1)),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create story';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
