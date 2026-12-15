import { NextRequest, NextResponse } from 'next/server';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { MAX_DAILY_STORIES } from '@/lib/festMoodUtils';
import { DEMO_STUDENTS } from '@/lib/festMoodDemo';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cicno = String(body?.cicno || '').trim();
    if (!cicno) {
      return NextResponse.json({ error: 'Please enter your CIC No.' }, { status: 400 });
    }

    const admin = getGameSupabaseAdmin();
    if (!admin) {
      const demo =
        DEMO_STUDENTS.find((s) => s.cicno.toLowerCase() === cicno.toLowerCase()) || {
          cicno: cicno.toUpperCase(),
          student_name: 'Wafy Participant',
          college_name: 'Darul Huda Wafy Campus, Pang',
          aff_no: '101',
          drive_file_id: null,
        };
      return NextResponse.json({
        student: demo,
        dailyStoriesUsed: 1,
        dailyStoriesRemaining: MAX_DAILY_STORIES - 1,
        demoMode: true,
      });
    }

    const { data: student, error } = await admin
      .from('students_cache')
      .select('cicno, student_name, college_name, aff_no, drive_file_id, is_performer, streak_days')
      .ilike('cicno', cicno)
      .maybeSingle();

    if (error || !student) {
      return NextResponse.json(
        { error: `No student found with CIC No. "${cicno}".` },
        { status: 404 }
      );
    }

    // Touch daily check-in streak (non-blocking if Phase 2 SQL not yet applied)
    let updatedStreak = student.streak_days ?? 0;
    try {
      const { data: streakRes } = await admin.rpc('touch_student_streak', {
        p_cicno: student.cicno,
      });
      if (typeof streakRes === 'number') updatedStreak = streakRes;
    } catch {
      // Ignore if touch_student_streak RPC hasn't been run yet
    }

    const sinceIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin
      .from('college_stories')
      .select('id', { count: 'exact', head: true })
      .eq('cicno', student.cicno)
      .gte('created_at', sinceIso);

    const used = count ?? 0;

    return NextResponse.json({
      student: {
        ...student,
        streak_days: updatedStreak,
      },
      dailyStoriesUsed: used,
      dailyStoriesRemaining: Math.max(0, MAX_DAILY_STORIES - used),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Verification failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
