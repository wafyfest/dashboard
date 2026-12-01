import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import { SUPERVISOR_TOKEN_COOKIE, verifySupervisorToken } from '@/lib/supervisorSession';
import { getEffectiveStageMode } from '@/lib/types/fest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/supervisor/attendance
 * Returns off-stage registrations & per-student attendance for the verified supervisor's assigned college.
 */
export async function GET(req: NextRequest) {
  const auth = await requireServerRole(['supervisor', 'admin']);
  if (!auth.ok) return auth.response;

  const session = verifySupervisorToken(req.cookies.get(SUPERVISOR_TOKEN_COOKIE)?.value);
  if (!session) {
    return NextResponse.json(
      { error: 'Supervisor code verification required.' },
      { status: 403 }
    );
  }

  const collegeAfflNo = session.college_affl_no;

  try {
    const [
      { data: regsData, error: regsErr },
      { data: eventsData, error: evErr },
      { data: studentsData, error: stErr },
      { data: attendanceData, error: attErr },
    ] = await Promise.all([
      auth.db
        .from('registrations')
        .select('id, item_id, college_affl_no, chest_no, cic_no, screening_status')
        .eq('college_affl_no', collegeAfflNo)
        .order('created_at', { ascending: true }),
      auth.db
        .from('events')
        .select('item_id, item_code, name_eng, name_mal, phase, category, mode, is_submission, is_screening'),
      auth.db
        .from('students')
        .select('id, name, cic_no, chest_no')
        .eq('college_affl_no', collegeAfflNo),
      auth.db
        .from('supervisor_attendance')
        .select('registration_id, item_id, is_present, marked_by_code, marked_at')
        .eq('college_affl_no', collegeAfflNo),
    ]);

    if (regsErr) return NextResponse.json({ error: regsErr.message }, { status: 500 });
    if (evErr) return NextResponse.json({ error: evErr.message }, { status: 500 });
    if (stErr) return NextResponse.json({ error: stErr.message }, { status: 500 });
    if (attErr) return NextResponse.json({ error: attErr.message }, { status: 500 });

    const eventMap = new Map<number, any>();
    (eventsData || []).forEach(ev => {
      if (getEffectiveStageMode(ev) === 'offstage') {
        eventMap.set(Number(ev.item_id), ev);
      }
    });

    const studentByCic = new Map<string, any>();
    const studentByChest = new Map<string, any>();
    (studentsData || []).forEach(st => {
      if (st.cic_no !== null && st.cic_no !== undefined) {
        studentByCic.set(String(st.cic_no).trim(), st);
      }
      if (st.chest_no) {
        studentByChest.set(String(st.chest_no).trim().toUpperCase(), st);
      }
    });

    const attendanceByRegId = new Map<string, any>();
    (attendanceData || []).forEach(att => {
      attendanceByRegId.set(String(att.registration_id), att);
    });

    const entries = (regsData || [])
      .filter(reg => eventMap.has(Number(reg.item_id)))
      .map(reg => {
        const ev = eventMap.get(Number(reg.item_id));
        const cicKey = reg.cic_no !== null && reg.cic_no !== undefined ? String(reg.cic_no).trim() : '';
        const chestKey = reg.chest_no ? String(reg.chest_no).trim().toUpperCase() : '';
        const student =
          (cicKey ? studentByCic.get(cicKey) : undefined) ||
          (chestKey ? studentByChest.get(chestKey) : undefined);
        const att = attendanceByRegId.get(String(reg.id));

        return {
          registration_id: String(reg.id),
          item_id: Number(reg.item_id),
          chest_no: reg.chest_no || student?.chest_no || null,
          cic_no: reg.cic_no ?? student?.cic_no ?? null,
          student_name: student?.name || (reg.chest_no ? `Chest #${reg.chest_no}` : 'Participant'),
          is_present: Boolean(att?.is_present),
          marked_at: att?.marked_at || null,
          item: ev,
        };
      });

    return NextResponse.json({
      collegeAfflNo,
      collegeName: session.college_name,
      entries,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to load supervisor attendance.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/supervisor/attendance
 * Marks a student's registration present/absent for the verified supervisor's assigned college.
 */
export async function POST(req: NextRequest) {
  const auth = await requireServerRole(['supervisor', 'admin']);
  if (!auth.ok) return auth.response;

  const session = verifySupervisorToken(req.cookies.get(SUPERVISOR_TOKEN_COOKIE)?.value);
  if (!session) {
    return NextResponse.json(
      { error: 'Supervisor code verification required.' },
      { status: 403 }
    );
  }

  let registrationId = '';
  let itemId = NaN;
  let isPresent = false;
  let chestNo: string | null = null;
  let cicNo: string | null = null;

  try {
    const body = await req.json();
    registrationId = String(body?.registration_id ?? '').trim();
    itemId = Number(body?.item_id);
    isPresent = Boolean(body?.is_present);
    chestNo = body?.chest_no ? String(body.chest_no).trim() : null;
    cicNo = body?.cic_no ? String(body.cic_no).trim() : null;
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!registrationId || !itemId || Number.isNaN(itemId)) {
    return NextResponse.json(
      { error: 'Valid registration_id and item_id are required.' },
      { status: 400 }
    );
  }

  // Ensure the registration actually belongs to the verified college
  const { data: reg, error: regErr } = await auth.db
    .from('registrations')
    .select('id, item_id, college_affl_no, chest_no, cic_no')
    .eq('id', registrationId)
    .eq('college_affl_no', session.college_affl_no)
    .maybeSingle();

  if (regErr) {
    return NextResponse.json({ error: regErr.message }, { status: 500 });
  }

  if (!reg) {
    return NextResponse.json(
      { error: 'Registration does not belong to your assigned college.' },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();
  const { error: upsertErr } = await auth.db
    .from('supervisor_attendance')
    .upsert(
      {
        college_affl_no: session.college_affl_no,
        item_id: Number(reg.item_id),
        registration_id: reg.id,
        chest_no: reg.chest_no || chestNo,
        cic_no: reg.cic_no ? String(reg.cic_no) : cicNo,
        is_present: isPresent,
        marked_by_code: session.code,
        marked_at: nowIso,
      },
      { onConflict: 'college_affl_no,item_id,registration_id' }
    );

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    registration_id: reg.id,
    item_id: Number(reg.item_id),
    is_present: isPresent,
    marked_at: nowIso,
  });
}
