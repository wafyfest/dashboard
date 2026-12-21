import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import { assertStageControllerAccess } from '@/lib/stageSession';
import { evaluateEventDeadlineSetting } from '@/lib/utils/istDate';
import { EventDeadlineSetting, isSpecialGroupEvent, isNoLinkScreeningEvent, getEventKind, isItemAllowedForCollegeOverride } from '@/lib/types/fest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['admin', 'convenor', 'college', 'stage_controller', 'result_entry'];

export async function GET(req: NextRequest) {
  const auth = await requireServerRole(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(req.url);
    const collegeAfflNo = url.searchParams.get('collegeAfflNo');

    const pageSize = 1000;
    let allData: any[] = [];
    let page = 0;
    let hasMore = true;

    while (hasMore) {
      let pageQuery = auth.db
        .from('registrations')
        .select('*')
        .order('created_at', { ascending: true })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (auth.role === 'college') {
        if (!auth.collegeAfflNo) {
          return NextResponse.json({ error: 'No college affiliation associated with this account.' }, { status: 403 });
        }
        pageQuery = pageQuery.eq('college_affl_no', auth.collegeAfflNo);
      } else if (collegeAfflNo) {
        pageQuery = pageQuery.eq('college_affl_no', Number(collegeAfflNo));
      }

      const { data, error } = await pageQuery;
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      if (data && data.length > 0) {
        allData = allData.concat(data);
        if (data.length < pageSize) {
          hasMore = false;
        } else {
          page++;
        }
      } else {
        hasMore = false;
      }
    }

    const sanitized = auth.role === 'college'
      ? allData.map(({ code_letter: _cl, round2_code_letter: _r2cl, ...rest }) => ({
          ...rest,
          code_letter: null,
          round2_code_letter: null,
        }))
      : allData;

    return NextResponse.json({ registrations: sanitized });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to fetch registrations' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const action = body?.action as string;

    if (action === 'update_attendance') {
      if (auth.role !== 'admin' && auth.role !== 'convenor' && auth.role !== 'stage_controller') {
        return NextResponse.json(
          { error: 'Forbidden: only admin, convenor, or stage controller can mark attendance.' },
          { status: 403 }
        );
      }

      const itemId = Number(body?.itemId);
      const chestNo = String(body?.chestNo ?? '').trim().toUpperCase();
      const attendanceStatus = String(body?.attendanceStatus ?? '').trim().toLowerCase();
      const round = Number(body?.round) === 2 ? 2 : 1;

      if (!itemId || Number.isNaN(itemId) || !chestNo) {
        return NextResponse.json({ error: 'Valid itemId and chestNo are required.' }, { status: 400 });
      }
      if (!['present', 'absent', 'pending'].includes(attendanceStatus)) {
        return NextResponse.json({ error: 'Invalid attendanceStatus. Must be present, absent, or pending.' }, { status: 400 });
      }

      const stageGuard = await assertStageControllerAccess(req, auth, itemId);
      if (stageGuard) return stageGuard;

      if (attendanceStatus === 'absent') {
        const { data: existingCode } = await auth.db
          .from('code_letters')
          .select('code_letter')
          .match({ item_id: itemId, chest_no: chestNo, round })
          .maybeSingle();

        if (existingCode?.code_letter) {
          return NextResponse.json(
            { error: `Reset Round ${round} code letter "${existingCode.code_letter}" before marking this participant absent.` },
            { status: 400 }
          );
        }
      }

      const markedAt = attendanceStatus === 'pending' ? null : new Date().toISOString();
      const statusCol = round === 2 ? 'round2_attendance_status' : 'attendance_status';
      const markedCol = round === 2 ? 'round2_attendance_marked_at' : 'attendance_marked_at';

      const updateRowWithFallback = async (table: 'registrations' | 'late_registrations') => {
        let { error } = await auth.db
          .from(table)
          .update({
            [statusCol]: attendanceStatus,
            [markedCol]: markedAt,
          })
          .match({ item_id: itemId, chest_no: chestNo });

        if (error?.message?.includes(markedCol)) {
          ({ error } = await auth.db
            .from(table)
            .update({ [statusCol]: attendanceStatus })
            .match({ item_id: itemId, chest_no: chestNo }));
        }
        return error;
      };

      const [updErr, lateUpdErr] = await Promise.all([
        updateRowWithFallback('registrations'),
        updateRowWithFallback('late_registrations'),
      ]);

      if (updErr) {
        if (updErr.message?.includes(statusCol)) {
          return NextResponse.json(
            { error: 'Attendance columns are missing on this database. Run the attendance migration in Supabase SQL Editor.' },
            { status: 500 }
          );
        }
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }
      if (lateUpdErr && !lateUpdErr.message?.includes(statusCol)) {
        return NextResponse.json({ error: lateUpdErr.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, attendance_marked_at: markedAt });
    }

    if (action === 'bulk_update_attendance') {
      if (auth.role !== 'admin' && auth.role !== 'convenor' && auth.role !== 'stage_controller') {
        return NextResponse.json(
          { error: 'Forbidden: only admin, convenor, or stage controller can mark attendance.' },
          { status: 403 }
        );
      }

      const itemId = Number(body?.itemId);
      const chestNos: string[] = Array.isArray(body?.chestNos)
        ? body.chestNos.map((c: unknown) => String(c ?? '').trim().toUpperCase()).filter(Boolean)
        : [];
      const attendanceStatus = String(body?.attendanceStatus ?? '').trim().toLowerCase();
      const round = Number(body?.round) === 2 ? 2 : 1;

      if (!itemId || Number.isNaN(itemId) || chestNos.length === 0) {
        return NextResponse.json({ error: 'Valid itemId and chestNos are required.' }, { status: 400 });
      }
      if (!['present', 'absent', 'pending'].includes(attendanceStatus)) {
        return NextResponse.json({ error: 'Invalid attendanceStatus.' }, { status: 400 });
      }

      const stageGuard = await assertStageControllerAccess(req, auth, itemId);
      if (stageGuard) return stageGuard;

      if (attendanceStatus === 'absent') {
        const { data: existingCodes } = await auth.db
          .from('code_letters')
          .select('chest_no, code_letter')
          .eq('item_id', itemId)
          .eq('round', round)
          .in('chest_no', chestNos);

        if (existingCodes && existingCodes.length > 0) {
          return NextResponse.json(
            { error: `Reset Round ${round} code letters before marking participants absent (${existingCodes.map((c: any) => c.chest_no).join(', ')}).` },
            { status: 400 }
          );
        }
      }

      const markedAt = attendanceStatus === 'pending' ? null : new Date().toISOString();
      const statusCol = round === 2 ? 'round2_attendance_status' : 'attendance_status';
      const markedCol = round === 2 ? 'round2_attendance_marked_at' : 'attendance_marked_at';

      const bulkUpdateWithFallback = async (table: 'registrations' | 'late_registrations') => {
        let { error } = await auth.db
          .from(table)
          .update({
            [statusCol]: attendanceStatus,
            [markedCol]: markedAt,
          })
          .eq('item_id', itemId)
          .in('chest_no', chestNos);

        if (error?.message?.includes(markedCol)) {
          ({ error } = await auth.db
            .from(table)
            .update({ [statusCol]: attendanceStatus })
            .eq('item_id', itemId)
            .in('chest_no', chestNos));
        }
        return error;
      };

      const [updErr, lateUpdErr] = await Promise.all([
        bulkUpdateWithFallback('registrations'),
        bulkUpdateWithFallback('late_registrations'),
      ]);

      if (updErr) {
        if (updErr.message?.includes(statusCol)) {
          return NextResponse.json(
            { error: 'Attendance columns are missing on this database. Run the attendance migration in Supabase SQL Editor.' },
            { status: 500 }
          );
        }
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }
      if (lateUpdErr && !lateUpdErr.message?.includes(statusCol)) {
        return NextResponse.json({ error: lateUpdErr.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, attendance_marked_at: markedAt });
    }

    if (action === 'update_round2_qualified') {
      if (auth.role !== 'admin' && auth.role !== 'convenor' && auth.role !== 'stage_controller') {
        return NextResponse.json(
          { error: 'Forbidden: only admin, convenor, or stage controller can update Round 2 qualification.' },
          { status: 403 }
        );
      }

      const itemId = Number(body?.itemId);
      const chestNos: string[] = Array.isArray(body?.chestNos)
        ? body.chestNos.map((c: unknown) => String(c ?? '').trim().toUpperCase()).filter(Boolean)
        : [];
      const qualified = Boolean(body?.qualified);

      if (!itemId || Number.isNaN(itemId) || chestNos.length === 0) {
        return NextResponse.json({ error: 'Valid itemId and chestNos are required.' }, { status: 400 });
      }

      if (!qualified) {
        const { data: existingR2Codes } = await auth.db
          .from('code_letters')
          .select('chest_no, code_letter')
          .eq('item_id', itemId)
          .eq('round', 2)
          .in('chest_no', chestNos);

        if (existingR2Codes && existingR2Codes.length > 0) {
          return NextResponse.json(
            { error: `Reset Round 2 code letter before removing participant (${existingR2Codes.map((c: any) => c.chest_no).join(', ')}).` },
            { status: 400 }
          );
        }
      }

      // Enforce strict Debate round quotas (Thamheediyya: 10 R1 / 8 R2; Aliya: 8 R1 / 6 R2)
      const { data: evRow } = await auth.db
        .from('events')
        .select('name_eng, phase, item_code')
        .eq('item_id', itemId)
        .maybeSingle();

      if (evRow && String(evRow.name_eng || '').toLowerCase().includes('debate')) {
        const isAliya =
          String(evRow.phase || '').toLowerCase().includes('aliya') ||
          String(evRow.item_code || '').toUpperCase().startsWith('A');
        const r1Limit = 8;
        const r2Limit = isAliya ? 6 : 10;

        const { data: allRegs, error: regsErr } = await auth.db
          .from('registrations')
          .select('chest_no, round2_qualified')
          .eq('item_id', itemId);

        if (regsErr) return NextResponse.json({ error: regsErr.message }, { status: 500 });

        const targetSet = new Set(chestNos);
        let nextR1 = 0;
        let nextR2 = 0;
        for (const r of allRegs || []) {
          const ch = String(r.chest_no ?? '').trim().toUpperCase();
          const willBeR2 = targetSet.has(ch) ? qualified : Boolean(r.round2_qualified);
          if (willBeR2) nextR2++;
          else nextR1++;
        }

        if (qualified && nextR2 > r2Limit) {
          return NextResponse.json(
            { error: `Round 2 quota exceeded: max ${r2Limit} participants allowed.` },
            { status: 400 }
          );
        }
        if (!qualified && nextR1 > r1Limit) {
          return NextResponse.json(
            { error: `Round 1 quota exceeded: max ${r1Limit} participants allowed.` },
            { status: 400 }
          );
        }
      }

      const [{ error: regErr }, { error: lateErr }] = await Promise.all([
        auth.db.from('registrations').update({ round2_qualified: qualified }).eq('item_id', itemId).in('chest_no', chestNos),
        auth.db.from('late_registrations').update({ round2_qualified: qualified }).eq('item_id', itemId).in('chest_no', chestNos),
      ]);

      if (regErr) return NextResponse.json({ error: regErr.message }, { status: 500 });
      if (lateErr && !lateErr.message?.includes('round2_qualified')) {
        return NextResponse.json({ error: lateErr.message }, { status: 500 });
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'swap_debate_groups') {
      if (auth.role !== 'admin' && auth.role !== 'convenor' && auth.role !== 'stage_controller') {
        return NextResponse.json(
          { error: 'Forbidden: only admin, convenor, or stage controller can swap groups.' },
          { status: 403 }
        );
      }

      const itemId = Number(body?.itemId);
      const toGroupB = String(body?.toGroupB ?? '').trim().toUpperCase();
      const toGroupA = String(body?.toGroupA ?? '').trim().toUpperCase();

      if (!itemId || Number.isNaN(itemId) || !toGroupB || !toGroupA || toGroupB === toGroupA) {
        return NextResponse.json({ error: 'Valid itemId, toGroupB, and toGroupA chest numbers are required.' }, { status: 400 });
      }

      const [{ data: c1 }, { data: c2 }] = await Promise.all([
        auth.db.from('code_letters').select('code_letter').match({ item_id: itemId, chest_no: toGroupB, round: 1 }).maybeSingle(),
        auth.db.from('code_letters').select('code_letter').match({ item_id: itemId, chest_no: toGroupA, round: 2 }).maybeSingle(),
      ]);

      if (c1?.code_letter) {
        return NextResponse.json({ error: `Reset Group A code letter "${c1.code_letter}" for Chest ${toGroupB} before swapping.` }, { status: 400 });
      }
      if (c2?.code_letter) {
        return NextResponse.json({ error: `Reset Group B code letter "${c2.code_letter}" for Chest ${toGroupA} before swapping.` }, { status: 400 });
      }

      const [{ error: e1 }, { error: e2 }] = await Promise.all([
        auth.db.from('registrations').update({ round2_qualified: true }).match({ item_id: itemId, chest_no: toGroupB }),
        auth.db.from('registrations').update({ round2_qualified: false }).match({ item_id: itemId, chest_no: toGroupA }),
      ]);

      if (e1) return NextResponse.json({ error: e1.message }, { status: 500 });
      if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });

      await Promise.all([
        auth.db.from('late_registrations').update({ round2_qualified: true }).match({ item_id: itemId, chest_no: toGroupB }),
        auth.db.from('late_registrations').update({ round2_qualified: false }).match({ item_id: itemId, chest_no: toGroupA }),
      ]);

      return NextResponse.json({ success: true });
    }

    if (action === 'update_screening') {
      if (auth.role !== 'admin' && auth.role !== 'convenor') {
        return NextResponse.json(
          { error: 'Forbidden: only admin/convenor can update screening status.' },
          { status: 403 }
        );
      }

      const ids = Array.isArray(body?.ids)
        ? body.ids.map((id: unknown) => String(id ?? '').trim()).filter(Boolean)
        : [];
      const status = body?.status;

      if (ids.length === 0 || !status) {
        return NextResponse.json({ error: 'Valid ids and status are required.' }, { status: 400 });
      }

      // Submission-gated rule: qualification requires an uploaded submission/video link
      // (except for online screening events that do not require link submission)
      if (status === 'qualified') {
        const { data: targetRegs, error: fetchErr } = await auth.db
          .from('registrations')
          .select('id, item_id, college_affl_no, chest_no')
          .in('id', ids);

        if (fetchErr) {
          return NextResponse.json({ error: fetchErr.message }, { status: 500 });
        }

        if (targetRegs && targetRegs.length > 0) {
          const itemIds = Array.from(new Set(targetRegs.map(r => Number(r.item_id)).filter(n => !Number.isNaN(n))));
          const { data: evRows } = await auth.db
            .from('events')
            .select('id, item_id, item_code, name_eng, phase, category, screening_no_link')
            .in('item_id', itemIds);

          const evByItemId = new Map<number, any>();
          (evRows || []).forEach(ev => evByItemId.set(Number(ev.item_id), ev));

          for (const reg of targetRegs) {
            const evRow = evByItemId.get(Number(reg.item_id));
            if (isNoLinkScreeningEvent(evRow)) {
              continue;
            }

            const { data: subEntry } = await auth.db
              .from('submission_entries')
              .select('id, file_url')
              .eq('item_id', reg.item_id)
              .or(`college_affl_no.eq.${reg.college_affl_no},chest_no.eq.${reg.chest_no}`)
              .not('file_url', 'is', null)
              .limit(1)
              .maybeSingle();

            let hasValidSub = Boolean(subEntry?.file_url && subEntry.file_url.trim());

            if (!hasValidSub && evRow?.id) {
              const { data: pfSub } = await auth.db
                .from('prefest_submissions')
                .select('id, youtube_url')
                .eq('event_id', evRow.id)
                .eq('college_affl_no', reg.college_affl_no)
                .not('youtube_url', 'is', null)
                .limit(1)
                .maybeSingle();

              if (pfSub?.youtube_url && pfSub.youtube_url.trim()) {
                hasValidSub = true;
              }
            }

            if (!hasValidSub) {
              return NextResponse.json(
                {
                  error: 'Cannot qualify participant: A video or submission link has not been uploaded yet.',
                },
                { status: 400 }
              );
            }
          }
        }
      }

      const updatePayload: Record<string, unknown> = {
        screening_status: status,
        screening_updated_at: body?.nowIso || new Date().toISOString(),
      };
      if (body?.remarks !== undefined) {
        updatePayload.screening_remarks = body.remarks;
      }

      const { error } = await auth.db
        .from('registrations')
        .update(updatePayload)
        .in('id', ids);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'clear_all') {
      const targetAffl = body?.collegeAfflNo !== undefined && body?.collegeAfflNo !== null
        ? Number(body.collegeAfflNo)
        : null;

      if (targetAffl !== null && Number.isNaN(targetAffl)) {
        return NextResponse.json({ error: 'Invalid collegeAfflNo.' }, { status: 400 });
      }

      if (targetAffl === null) {
        if (auth.role !== 'admin') {
          return NextResponse.json(
            { error: 'Forbidden: only admin can clear all registrations.' },
            { status: 403 }
          );
        }
        const results = await Promise.all([
          auth.db.from('registrations').delete().gte('college_affl_no', 0),
          auth.db.from('late_registrations').delete().gte('college_affl_no', 0),
          auth.db.from('submission_entries').delete().gte('college_affl_no', 0),
        ]);
        const err = results.find(r => r.error)?.error;
        if (err) return NextResponse.json({ error: err.message }, { status: 500 });
      } else {
        if (auth.role !== 'admin') {
          if (
            auth.role !== 'college' ||
            auth.collegeAfflNo === null ||
            Number(auth.collegeAfflNo) !== targetAffl
          ) {
            return NextResponse.json(
              { error: 'Forbidden: you can only clear registrations for your own college.' },
              { status: 403 }
            );
          }
        }
        const results = await Promise.all([
          auth.db.from('registrations').delete().eq('college_affl_no', targetAffl),
          auth.db.from('late_registrations').delete().eq('college_affl_no', targetAffl),
          auth.db.from('submission_entries').delete().eq('college_affl_no', targetAffl),
        ]);
        const err = results.find(r => r.error)?.error;
        if (err) return NextResponse.json({ error: err.message }, { status: 500 });
      }

      return NextResponse.json({ success: true });
    }

    const itemId = Number(body?.itemId);
    const collegeAfflNo = Number(body?.collegeAfflNo);

    if (!itemId || Number.isNaN(itemId) || !collegeAfflNo || Number.isNaN(collegeAfflNo)) {
      return NextResponse.json(
        { error: 'Valid itemId and collegeAfflNo are required.' },
        { status: 400 }
      );
    }

    // Enforce college ownership: a college user may only modify its own registrations; admins may override
    if (action === 'register' || action === 'unregister') {
      const isAdminOverride = auth.role === 'admin';
      if (auth.role !== 'college' && !isAdminOverride) {
        return NextResponse.json(
          { error: 'Forbidden: only college representatives or administrators can register or unregister participants.' },
          { status: 403 }
        );
      }
      if (auth.role === 'college' && (auth.collegeAfflNo === null || Number(auth.collegeAfflNo) !== collegeAfflNo)) {
        return NextResponse.json(
          { error: 'Forbidden: you can only manage registrations for your own college.' },
          { status: 403 }
        );
      }
      const [eventRes, settingsRes, collegeRes, cellRes, deadlineRes] = await Promise.all([
        auth.db.from('events').select('id, item_id, item_code, reg_deadline, fine_deadline, is_locked, is_screening, is_submission, mode, min_participants, max_participants, no_of_participants, name_eng, point_type, phase, category').eq('item_id', itemId).maybeSingle(),
        auth.db.from('fest_settings').select('reg_deadline, fine_deadline').limit(1).maybeSingle(),
        auth.db.from('colleges').select('id, affl_no, manual_lock_override').eq('affl_no', collegeAfflNo).maybeSingle(),
        auth.db.from('entry_locks').select('is_open, updated_at').eq('item_id', itemId).eq('college_affl_no', collegeAfflNo).maybeSingle(),
        auth.db.from('event_deadline_settings').select('*'),
      ]);

      if (eventRes.error) {
        return NextResponse.json({ error: `Database error querying event ${itemId}: ${eventRes.error.message}` }, { status: 500 });
      }
      if (!eventRes.data) {
        return NextResponse.json({ error: `Event ${itemId} not found.` }, { status: 404 });
      }
      if (collegeRes.error) {
        return NextResponse.json({ error: `Database error querying college ${collegeAfflNo}: ${collegeRes.error.message}` }, { status: 500 });
      }
      if (!collegeRes.data) {
        return NextResponse.json({ error: `College ${collegeAfflNo} not found.` }, { status: 404 });
      }

      const eventKind = getEventKind(eventRes.data);

      const dlList: EventDeadlineSetting[] = deadlineRes.data || [];
      const kindSetting = dlList.find(s => s.event_kind === eventKind) || dlList.find(s => s.event_kind === 'general');
      const activeSetting = kindSetting || {
        no_fine_deadline: eventRes.data.reg_deadline || settingsRes.data?.reg_deadline,
        fine_deadline: eventRes.data.fine_deadline || settingsRes.data?.fine_deadline
      };
      const deadlineEval = evaluateEventDeadlineSetting(activeSetting, new Date());

      // Cutoff time: after super_fine (or fine / no_fine) deadline has passed
      const cutoffIso = (activeSetting as any).super_fine_deadline || (activeSetting as any).fine_deadline || (activeSetting as any).no_fine_deadline;
      const cutoffMs = cutoffIso ? new Date(cutoffIso).getTime() : Infinity;
      const isPastDeadline = deadlineEval.tier === 'closed' || (cutoffMs !== Infinity && Date.now() > cutoffMs);

      const isCollegeUnlocked = Boolean(collegeRes.data?.manual_lock_override);
      const isCellExplicitlyClosed = cellRes.data?.is_open === false;
      const isItemLocked = Boolean(eventRes.data?.is_locked);

      if (auth.role === 'college') {
        if (!isCollegeUnlocked) {
          return NextResponse.json(
            {
              error: `Registration locked: Your institution (#${collegeAfflNo}) has been locked by fest administration.`,
            },
            { status: 403 }
          );
        }

        if (deadlineEval.tier === 'upcoming') {
          return NextResponse.json(
            {
              error: `Registration has not opened yet for event ${eventRes.data.item_code || itemId}.`,
            },
            { status: 403 }
          );
        }

        if (isCellExplicitlyClosed || isItemLocked) {
          return NextResponse.json(
            { error: `Registration locked: Event ${eventRes.data.item_code || itemId} is locked.` },
            { status: 403 }
          );
        }

        if ((activeSetting as any)?.is_active === false) {
          const kindLabel = eventKind === 'onstage' ? 'On-Stage' : eventKind === 'offstage' ? 'Off-Stage' : eventKind === 'screening' ? 'Screening' : eventKind === 'submission' ? 'Digital Submission' : 'General';
          return NextResponse.json(
            {
              error: `Registration disabled: Registrations for ${kindLabel} events are currently disabled by administration.`,
            },
            { status: 403 }
          );
        }

        if (isPastDeadline || !deadlineEval.canRegister) {
          return NextResponse.json(
            {
              error: `Registration locked: Deadline passed for event ${eventRes.data.item_code || itemId}.`,
            },
            { status: 403 }
          );
        }
      }

      const dbClient = (auth as any).sessionDb || auth.db;

      if (action === 'register') {
        if (!isItemAllowedForCollegeOverride(collegeAfflNo, itemId)) {
          return NextResponse.json(
            { error: `Event ${eventRes.data.item_code || itemId} is not permitted for College #${collegeAfflNo}.` },
            { status: 403 }
          );
        }

        let chestNos = Array.isArray(body?.chestNos)
          ? body.chestNos.map((c: unknown) => String(c ?? '').trim()).filter(Boolean)
          : [];

        const isSpecialGroup = isSpecialGroupEvent(eventRes.data);
        const isInstitutionalEntry = isSpecialGroup || chestNos.some((c: string) => c.startsWith('COL-') || c === 'COLLEGE');

        if (isInstitutionalEntry) {
          // For Special Group Events, register under the College institutional identifier
          chestNos = [`COL-${collegeAfflNo}`];
        } else {
          // Validate participant count against event min/max bounds for standard events
          const minReq = eventRes.data.min_participants ?? eventRes.data.no_of_participants ?? 1;
          const maxReq = eventRes.data.max_participants ?? eventRes.data.no_of_participants ?? (eventRes.data.no_of_participants == null ? 50 : 1);

          if (chestNos.length < minReq) {
            return NextResponse.json(
              { error: `Registration rejected: ${eventRes.data.name_eng || 'This event'} requires at least ${minReq} participants (submitted ${chestNos.length}).` },
              { status: 400 }
            );
          }

          if (chestNos.length > maxReq) {
            return NextResponse.json(
              { error: `Registration rejected: ${eventRes.data.name_eng || 'This event'} allows at most ${maxReq} participants (submitted ${chestNos.length}).` },
              { status: 400 }
            );
          }

          // Pre-validate against blocked_students
          if (chestNos.length > 0) {
            const { data: blockedList } = await auth.db
              .from('blocked_students')
              .select('student_id, cic_no, reason, students(name)')
              .eq('is_active', true)
              .eq('college_affl_no', collegeAfflNo);

            if (blockedList && blockedList.length > 0) {
              const numericLookups = chestNos
                .filter((c: string) => /^\d+$/.test(c))
                .map((c: string) => Number(c));

              for (const b of (blockedList as any[])) {
                const match = chestNos.some((cn: string) =>
                  cn === String(b.cic_no) ||
                  cn === b.student_id ||
                  cn === `ST-${b.cic_no}` ||
                  numericLookups.includes(Number(b.cic_no))
                );
                if (match) {
                  const studentName = (b.students as any)?.name || 'Participant';
                  return NextResponse.json(
                    { error: `Registration rejected: Student "${studentName}" (CIC: ${b.cic_no}) is blocked from festival participation (${b.reason}).` },
                    { status: 403 }
                  );
                }
              }
            }
          }
        }

        let dbRows: any = null;
        let rpcError: any = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await dbClient.rpc('register_college_for_item_tx', {
            p_item_id: itemId,
            p_college_affl_no: collegeAfflNo,
            p_chest_nos: chestNos,
          });
          dbRows = res.data;
          rpcError = res.error;
          if (
            rpcError &&
            attempt === 0 &&
            (rpcError.message?.includes('fetch failed') ||
              rpcError.code === 'PGRST000' ||
              rpcError.code === '57P01')
          ) {
            await new Promise(r => setTimeout(r, 250));
            continue;
          }
          break;
        }

        if (rpcError) {
          return NextResponse.json(
            { error: `Database Transaction Error (${rpcError.code || 'FAIL'}): ${rpcError.message}` },
            { status: 500 }
          );
        }

        if (isAdminOverride) {
          // Admin edits should not generate late-registration fines (and must not be re-flagged by sync_all_late_registrations)
          const noFineIso = (activeSetting as any)?.no_fine_deadline;
          if (noFineIso) {
            const noFineMs = new Date(noFineIso).getTime();
            if (!Number.isNaN(noFineMs) && Date.now() > noFineMs) {
              const safeCreatedAt = new Date(noFineMs - 1000).toISOString();
              await auth.db
                .from('registrations')
                .update({ created_at: safeCreatedAt })
                .match({ item_id: itemId, college_affl_no: collegeAfflNo });
            }
          }

          await auth.db
            .from('late_registrations')
            .delete()
            .match({ item_id: itemId, college_affl_no: collegeAfflNo });

          const { data: remainingLate } = await auth.db
            .from('late_registrations')
            .select('id')
            .eq('college_affl_no', collegeAfflNo)
            .eq('is_waived', false)
            .limit(1);

          await auth.db
            .from('colleges')
            .update({ fine_status: Boolean(remainingLate && remainingLate.length > 0) })
            .eq('affl_no', collegeAfflNo);
        }

        // Keep prefest_registrations in sync for Screening and Submission events
        if (
          eventRes.data.is_screening ||
          eventRes.data.is_submission ||
          (eventRes.data as any).mode === 'screening' ||
          (eventRes.data as any).mode === 'submission'
        ) {
          const eventType =
            eventRes.data.is_screening || (eventRes.data as any).mode === 'screening'
              ? 'SCREENING'
              : 'SUBMISSION';
          try {
            await auth.db.from('prefest_registrations').upsert(
              {
                college_id: collegeRes.data.id,
                college_affl_no: collegeAfflNo,
                event_id: (eventRes.data as any).id,
                event_type: eventType,
                registration_status: 'registered',
              },
              { onConflict: 'college_id,event_id' }
            );
          } catch (pfErr) {
            console.warn('Pre-fest registration sync notice:', pfErr);
          }
        }

        return NextResponse.json({
          success: true,
          rows: dbRows ?? [],
          adminOverride: isAdminOverride,
          deadlineTier: isAdminOverride ? 'on_time' : deadlineEval.tier,
          fineAmount: isAdminOverride ? 0 : deadlineEval.fineAmount,
        });
      }

      const { error: rpcError } = await dbClient.rpc('register_college_for_item_tx', {
        p_item_id: itemId,
        p_college_affl_no: collegeAfflNo,
        p_chest_nos: [],
      });

      if (rpcError) {
        return NextResponse.json(
          { error: `Database Transaction Error: ${rpcError.message}` },
          { status: 500 }
        );
      }

      const results = await Promise.all([
        auth.db.from('late_registrations').delete().match({ item_id: itemId, college_affl_no: collegeAfflNo }),
        auth.db.from('submission_entries').delete().match({ item_id: itemId, college_affl_no: collegeAfflNo }),
        (eventRes.data.is_screening || eventRes.data.is_submission || (eventRes.data as any).mode === 'screening' || (eventRes.data as any).mode === 'submission')
          ? auth.db.from('prefest_registrations').delete().match({ college_affl_no: collegeAfflNo, event_id: (eventRes.data as any).id })
          : Promise.resolve({ error: null }),
      ]);
      const err = results.find(r => r.error)?.error;
      if (err) return NextResponse.json({ error: err.message }, { status: 500 });

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
