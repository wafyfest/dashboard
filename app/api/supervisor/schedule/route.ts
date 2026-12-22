import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import { getSupervisorDb } from '@/lib/supervisorDb';
import { SUPERVISOR_TOKEN_COOKIE, verifySupervisorToken } from '@/lib/supervisorSession';
import { getEffectiveScheduleStatus } from '@/lib/utils/scheduleStatusCore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/supervisor/schedule
 * Fetches schedules, stages, and events from the dedicated Supervisor DB
 * so SupervisorView does not need to poll the main Fest DB.
 */
export async function GET(req: NextRequest) {
  const session = verifySupervisorToken(req.cookies.get(SUPERVISOR_TOKEN_COOKIE)?.value);
  let fallbackDb = null;
  if (!session) {
    const auth = await requireServerRole(['supervisor', 'admin']);
    if (!auth.ok) return auth.response;
    fallbackDb = auth.db;
  }

  const supDb = getSupervisorDb() ?? fallbackDb;
  if (!supDb) {
    return NextResponse.json({ error: 'Supervisor database is not configured.' }, { status: 503 });
  }

  try {
    const [
      { data: schedulesData, error: schedErr },
      { data: stagesData, error: stageErr },
      { data: eventsData, error: evErr },
    ] = await Promise.all([
      supDb.from('schedules').select('*').order('starting', { ascending: true }),
      supDb.from('stages').select('*').order('stage_number', { ascending: true }),
      supDb
        .from('events')
        .select(
          'item_id, item_code, name_eng, name_mal, phase, category, mode, is_submission, is_screening'
        ),
    ]);

    if (schedErr) return NextResponse.json({ error: schedErr.message }, { status: 500 });
    if (stageErr) return NextResponse.json({ error: stageErr.message }, { status: 500 });
    if (evErr) return NextResponse.json({ error: evErr.message }, { status: 500 });

    const stageMap = new Map<number, any>();
    (stagesData || []).forEach(st => {
      stageMap.set(Number(st.stage_number), st);
    });

    const eventMap = new Map<number, any>();
    (eventsData || []).forEach(ev => {
      eventMap.set(Number(ev.item_id), ev);
    });

    const nowMs = Date.now();
    const schedules = (schedulesData || []).map(s => ({
      ...s,
      status: getEffectiveScheduleStatus(s as any, nowMs),
      stage: stageMap.get(Number(s.stage_number)) || null,
      item: eventMap.get(Number(s.item_id)) || null,
    }));

    return NextResponse.json(
      {
        schedules,
        stages: stagesData || [],
      },
      {
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to load supervisor schedule.' },
      { status: 500 }
    );
  }
}
