import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { verifyFestMoodAdmin } from '@/lib/verifyAdmin';
import { LiveStageStatus } from '@/lib/festMoodUtils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set<LiveStageStatus>([
  'ON_STAGE',
  'CALLING_GREEN_ROOM',
  'UPCOMING',
  'BREAK',
]);

export async function GET(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  const [stagesRes, collegesRes] = await Promise.all([
    auth.admin.from('live_stages').select('*').order('stage_id', { ascending: true }),
    auth.admin.from('students_cache').select('aff_no, college_name').limit(2500),
  ]);

  if (stagesRes.error) {
    return NextResponse.json({ error: stagesRes.error.message }, { status: 500 });
  }

  const collegeMap = new Map<string, string>();
  for (const row of collegesRes.data || []) {
    const aff = String(row.aff_no || '').trim();
    if (aff && !collegeMap.has(aff)) {
      collegeMap.set(aff, String(row.college_name || `Campus AFF-${aff}`));
    }
  }

  const colleges = Array.from(collegeMap.entries())
    .map(([aff_no, college_name]) => ({ aff_no, college_name }))
    .sort((a, b) => a.aff_no.localeCompare(b.aff_no, undefined, { numeric: true }));

  return NextResponse.json({ stages: stagesRes.data || [], colleges });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFestMoodAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const stageId = String(body?.stage_id || '').trim();
    const stageName = String(body?.stage_name || '').trim();
    const currentEvent = String(body?.current_event || '').trim();
    const currentCollegeAff =
      String(body?.current_college_aff || '')
        .replace(/^AFF-/i, '')
        .trim() || null;
    const status = String(body?.status || 'UPCOMING').trim() as LiveStageStatus;
    const nextEvent = String(body?.next_event || '').trim() || null;

    if (!stageId || !currentEvent || !VALID_STATUSES.has(status)) {
      return NextResponse.json(
        { error: 'stage_id, current_event, and valid status are required.' },
        { status: 400 }
      );
    }

    const { data, error } = await auth.admin
      .from('live_stages')
      .upsert(
        {
          stage_id: stageId,
          stage_name: stageName || stageId,
          current_event: currentEvent,
          current_college_aff: currentCollegeAff,
          status,
          next_event: nextEvent,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'stage_id' }
      )
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    revalidateTag('fest-mood-stages', 'max');
    revalidatePath('/api/stages');
    revalidatePath('/');
    return NextResponse.json({ stage: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update stage';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
