import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireServerRole } from '@/lib/serverAuth';
import { assertStageControllerAccess } from '@/lib/stageSession';
import { getSupervisorDb, isSupervisorDbConfigured } from '@/lib/supervisorDb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Recomputes and updates colleges.fine_status across late_registrations, appeals, and manual fines. */
async function recalculateCollegeFineStatus(db: any, afflNo: number): Promise<boolean> {
  const [lateRes, appealRes, colRes] = await Promise.all([
    db
      .from('late_registrations')
      .select('id')
      .eq('college_affl_no', afflNo)
      .eq('is_waived', false)
      .eq('is_paid', false)
      .limit(1),
    db
      .from('appeals')
      .select('id')
      .eq('college_affl_no', afflNo)
      .eq('is_waived', false)
      .eq('is_paid', false)
      .limit(1),
    db
      .from('colleges')
      .select('manual_fine_amount')
      .eq('affl_no', afflNo)
      .maybeSingle(),
  ]);

  const shouldBeFineStatus = Boolean(
    (lateRes.data && lateRes.data.length > 0) ||
    (appealRes.data && appealRes.data.length > 0) ||
    (colRes.data && (colRes.data.manual_fine_amount || 0) > 0)
  );

  await db.from('colleges').update({ fine_status: shouldBeFineStatus }).eq('affl_no', afflNo);
  return shouldBeFineStatus;
}

async function syncScheduleToSupervisorDb(mainDb: any, itemId: number) {
  if (!isSupervisorDbConfigured()) return;
  const supDb = getSupervisorDb();
  if (!supDb) return;
  try {
    const { data: rows } = await mainDb
      .from('schedules')
      .select('id, item_id, stage_number, starting, ending, status, status_override, updated_at')
      .eq('item_id', itemId);
    if (rows && rows.length > 0) {
      await supDb.from('schedules').upsert(rows, { onConflict: 'id' });
    }
  } catch (err) {
    console.warn('[admin/manage] Failed to mirror schedule to Supervisor DB:', err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action as string;

    if (action === 'log_audit') {
      const auth = await requireServerRole([
        'admin',
        'convenor',
        'college',
        'stage_controller',
        'result_entry',
        'supervisor',
      ]);
      if (!auth.ok) return auth.response;

      // Temporarily disabled to reduce Postgres load
      return NextResponse.json({ success: true, disabled: true });
    }

    if (action === 'update_schedule_status') {
      const auth = await requireServerRole(['admin', 'convenor', 'stage_controller', 'result_entry']);
      if (!auth.ok) return auth.response;

      const itemId = Number(body?.itemId);
      if (!itemId || Number.isNaN(itemId)) {
        return NextResponse.json({ error: 'Valid itemId is required.' }, { status: 400 });
      }

      const stageGuard = await assertStageControllerAccess(req, auth, itemId);
      if (stageGuard) return stageGuard;

      const statusVal = body?.status || 'Upcoming';
      const statusOverride = body?.status_override !== undefined ? Boolean(body.status_override) : true;
      const nowIso = new Date().toISOString();

      const { data: existingRows, error: selErr } = await auth.db
        .from('schedules')
        .select('id')
        .eq('item_id', itemId);

      if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });

      if (existingRows && existingRows.length > 0) {
        let { error } = await auth.db
          .from('schedules')
          .update({ status: statusVal, status_override: statusOverride, updated_at: nowIso })
          .eq('item_id', itemId);
        if (error && error.message?.includes('status_override')) {
          ({ error } = await auth.db
            .from('schedules')
            .update({ status: statusVal, updated_at: nowIso })
            .eq('item_id', itemId));
        }
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      } else {
        let { error } = await auth.db.from('schedules').insert({
          item_id: itemId,
          status: statusVal,
          status_override: statusOverride,
          starting: nowIso,
          stage_number: null,
          updated_at: nowIso
        });
        if (error && error.message?.includes('status_override')) {
          ({ error } = await auth.db.from('schedules').insert({
            item_id: itemId,
            status: statusVal,
            starting: nowIso,
            stage_number: null,
            updated_at: nowIso
          }));
        }
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await syncScheduleToSupervisorDb(auth.db, itemId);

      return NextResponse.json({ success: true });
    }

    if (action === 'save_schedule') {
      const auth = await requireServerRole(['admin', 'convenor', 'stage_controller']);
      if (!auth.ok) return auth.response;

      const itemId = Number(body?.itemId);
      if (!itemId || Number.isNaN(itemId)) {
        return NextResponse.json({ error: 'Valid itemId is required.' }, { status: 400 });
      }

      const stageGuard = await assertStageControllerAccess(req, auth, itemId);
      if (stageGuard) return stageGuard;

      const schedulePayload = body?.payload;
      if (!schedulePayload || typeof schedulePayload !== 'object') {
        return NextResponse.json({ error: 'Invalid schedule payload.' }, { status: 400 });
      }

      // Check if event is off-stage or submission event (cannot be allocated a stage venue)
      const { data: itemData } = await auth.db
        .from('events')
        .select('mode, is_submission')
        .eq('item_id', itemId)
        .maybeSingle();

      const isOffstageOrSubmission = itemData && (
        itemData.mode === 'offstage' ||
        itemData.mode === 'submission' ||
        itemData.is_submission === true
      );

      const resolvedStageNumber = isOffstageOrSubmission
        ? null
        : (schedulePayload.stage_number !== null && schedulePayload.stage_number !== undefined && !Number.isNaN(Number(schedulePayload.stage_number)))
          ? Number(schedulePayload.stage_number)
          : null;

      const cleanSchedule = {
        stage_number: resolvedStageNumber,
        starting: schedulePayload.starting,
        ending: schedulePayload.ending ?? null,
        status: schedulePayload.status ?? 'Upcoming',
        status_override: Boolean(schedulePayload.status_override),
      };

      const { data: existingRows, error: selErr } = await auth.db
        .from('schedules')
        .select('id')
        .eq('item_id', itemId);
      if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });

      if (existingRows && existingRows.length > 0) {
        let { error } = await auth.db
          .from('schedules')
          .update({ ...cleanSchedule, updated_at: new Date().toISOString() })
          .eq('item_id', itemId);
        if (error && error.message?.includes('status_override')) {
          const { status_override: _ignored, ...fallbackSchedule } = cleanSchedule;
          ({ error } = await auth.db
            .from('schedules')
            .update({ ...fallbackSchedule, updated_at: new Date().toISOString() })
            .eq('item_id', itemId));
        }
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      } else {
        let { error } = await auth.db.from('schedules').insert({
          item_id: itemId,
          ...cleanSchedule,
        });
        if (error && error.message?.includes('status_override')) {
          const { status_override: _ignored, ...fallbackSchedule } = cleanSchedule;
          ({ error } = await auth.db.from('schedules').insert({
            item_id: itemId,
            ...fallbackSchedule,
          }));
        }
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await syncScheduleToSupervisorDb(auth.db, itemId);

      return NextResponse.json({ success: true });
    }

    // All other admin/convenor management actions
    const auth = await requireServerRole(['admin', 'convenor']);
    if (!auth.ok) return auth.response;

    if (action === 'update_college') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can update college settings and overrides.' }, { status: 403 });
      }
      const afflNo = Number(body?.afflNo);
      const updates = body?.updates;
      if (!afflNo || Number.isNaN(afflNo) || !updates || typeof updates !== 'object') {
        return NextResponse.json({ error: 'Valid afflNo and updates are required.' }, { status: 400 });
      }
      const { error } = await auth.db.from('colleges').update(updates).eq('affl_no', afflNo);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    if (action === 'apply_college_fine') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can apply institutional fines.' }, { status: 403 });
      }
      const afflNo = Number(body?.afflNo);
      const amount = Math.max(0, Number(body?.amount) || 0);
      const reason = String(body?.reason ?? '').trim();
      if (!afflNo || Number.isNaN(afflNo)) {
        return NextResponse.json({ error: 'Valid college afflNo is required.' }, { status: 400 });
      }

      const { error } = await auth.db.from('colleges').update({
        fine_status: true,
        manual_fine_amount: amount,
        fine_reason: reason || 'Administrative Penalty',
      }).eq('affl_no', afflNo);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, amount, reason });
    }

    if (action === 'waive_college_all_fines') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can waive institutional fines.' }, { status: 403 });
      }
      const afflNo = Number(body?.afflNo);
      if (!afflNo || Number.isNaN(afflNo)) {
        return NextResponse.json({ error: 'Valid college afflNo is required.' }, { status: 400 });
      }

      // Reset manual college fine
      const collegeUpdate = auth.db.from('colleges').update({
        fine_status: false,
        manual_fine_amount: 0,
        fine_reason: null,
      }).eq('affl_no', afflNo);

      // Waive all late registrations and unpaid appeals for this college
      const nowIso = new Date().toISOString();
      const lateUpdate = auth.db.from('late_registrations').update({
        is_waived: true,
        waived_at: nowIso,
      }).eq('college_affl_no', afflNo);

      const appealUpdate = auth.db.from('appeals').update({
        is_waived: true,
        waived_at: nowIso,
      }).eq('college_affl_no', afflNo).eq('is_paid', false);

      const [resCol, resLate, resAppeal] = await Promise.all([collegeUpdate, lateUpdate, appealUpdate]);
      if (resCol.error) return NextResponse.json({ error: resCol.error.message }, { status: 500 });
      if (resLate.error) return NextResponse.json({ error: resLate.error.message }, { status: 500 });
      if (resAppeal.error) return NextResponse.json({ error: resAppeal.error.message }, { status: 500 });

      return NextResponse.json({ success: true });
    }

    if (action === 'toggle_late_entry_waiver') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can toggle entry-level waivers.' }, { status: 403 });
      }
      const isUuid = (val: any) => typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
      const rawId = body?.id ? String(body.id) : null;
      const lateEntryId = rawId && isUuid(rawId) ? rawId : null;
      const itemId = body?.itemId != null ? Number(body.itemId) : null;
      const chestNo = body?.chestNo ? String(body.chestNo).trim() : null;
      const collegeAfflNo = body?.collegeAfflNo != null ? Number(body.collegeAfflNo) : null;
      const isWaived = Boolean(body?.isWaived);

      let query = auth.db.from('late_registrations').update({
        is_waived: isWaived,
        waived_at: isWaived ? new Date().toISOString() : null,
      });

      if (lateEntryId) {
        query = query.eq('id', lateEntryId);
      } else if (itemId != null && chestNo) {
        query = query.eq('item_id', itemId).eq('chest_no', chestNo);
        if (collegeAfflNo != null) {
          query = query.eq('college_affl_no', collegeAfflNo);
        }
      } else if (itemId != null && collegeAfflNo != null) {
        query = query.eq('item_id', itemId).eq('college_affl_no', collegeAfflNo);
      } else {
        return NextResponse.json({ error: 'Entry identifier (id, itemId + chestNo, or itemId + collegeAfflNo) required.' }, { status: 400 });
      }

      const { data, error } = await query.select('college_affl_no').limit(1);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      // If no row was updated and we have item, chest, and college, upsert the late registration record
      if ((!data || data.length === 0) && itemId != null && collegeAfflNo != null && chestNo) {
        await auth.db.from('late_registrations').upsert({
          item_id: itemId,
          college_affl_no: collegeAfflNo,
          chest_no: chestNo,
          is_waived: isWaived,
          waived_at: isWaived ? new Date().toISOString() : null,
          late_reason: 'Late Registration (Waived)',
          fine_tier: 'fine',
          fine_amount: Number(body?.fineAmount) || 200,
        }, { onConflict: 'item_id,chest_no' });
      }

      const affl = collegeAfflNo ?? (data && data[0]?.college_affl_no);
      if (affl) {
        await recalculateCollegeFineStatus(auth.db, Number(affl));
      }

      return NextResponse.json({ success: true, isWaived });
    }

    if (action === 'toggle_appeal_waiver') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can waive appeal fees.' }, { status: 403 });
      }
      const appealId = String(body?.appealId ?? '').trim();
      const isWaived = Boolean(body?.isWaived);
      if (!appealId) {
        return NextResponse.json({ error: 'appealId is required.' }, { status: 400 });
      }

      const { data: updatedAppeal, error: updErr } = await auth.db
        .from('appeals')
        .update({
          is_waived: isWaived,
          waived_at: isWaived ? new Date().toISOString() : null,
        })
        .eq('id', appealId)
        .select('college_affl_no')
        .maybeSingle();

      if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
      if (!updatedAppeal) return NextResponse.json({ error: 'Appeal not found.' }, { status: 404 });

      if (updatedAppeal.college_affl_no != null) {
        await recalculateCollegeFineStatus(auth.db, Number(updatedAppeal.college_affl_no));
      }

      return NextResponse.json({ success: true, isWaived });
    }

    if (action === 'waive_college_manual_fine') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can waive institutional fines.' }, { status: 403 });
      }
      const afflNo = Number(body?.afflNo);
      if (!afflNo || Number.isNaN(afflNo)) {
        return NextResponse.json({ error: 'Valid college afflNo is required.' }, { status: 400 });
      }

      const { error } = await auth.db.from('colleges').update({
        manual_fine_amount: 0,
        fine_reason: null,
      }).eq('affl_no', afflNo);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      await recalculateCollegeFineStatus(auth.db, afflNo);
      return NextResponse.json({ success: true });
    }

    if (action === 'clear_late_registrations') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can clear fines and late registrations.' }, { status: 403 });
      }
      const afflNo = body?.collegeAfflNo !== undefined && body?.collegeAfflNo !== null
        ? Number(body.collegeAfflNo)
        : null;

      if (afflNo !== null && !Number.isNaN(afflNo)) {
        const [delRes, colRes] = await Promise.all([
          auth.db.from('late_registrations').delete().eq('college_affl_no', afflNo),
          auth.db.from('colleges').update({ manual_fine_amount: 0, fine_reason: null }).eq('affl_no', afflNo),
        ]);
        const err = delRes.error || colRes.error;
        if (err) return NextResponse.json({ error: err.message }, { status: 500 });
        await recalculateCollegeFineStatus(auth.db, afflNo);
      } else {
        const [delRes, colRes, unpaidAppealColRes] = await Promise.all([
          auth.db.from('late_registrations').delete().gte('college_affl_no', 0),
          auth.db.from('colleges').update({ fine_status: false, manual_fine_amount: 0, fine_reason: null }).gte('college_affl_no', 0),
          auth.db.from('appeals').select('college_affl_no').eq('is_paid', false).eq('is_waived', false),
        ]);
        const err = delRes.error || colRes.error;
        if (err) return NextResponse.json({ error: err.message }, { status: 500 });
        const appealAffls = Array.from(new Set((unpaidAppealColRes.data || []).map((r: any) => Number(r.college_affl_no)).filter(Boolean)));
        if (appealAffls.length > 0) {
          await auth.db.from('colleges').update({ fine_status: true }).in('affl_no', appealAffls);
        }
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'save_item') {
      const itemId = body?.itemId ? Number(body.itemId) : null;
      const payload = body?.payload;
      if (!payload || typeof payload !== 'object') {
        return NextResponse.json({ error: 'Invalid event payload.' }, { status: 400 });
      }

      if (itemId) {
        const { data, error } = await auth.db
          .from('events')
          .update(payload)
          .eq('item_id', itemId)
          .select()
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true, data });
      }

      const { data, error } = await auth.db
        .from('events')
        .insert(payload)
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, data });
    }

    if (action === 'update_item_deadlines') {
      const itemIds = Array.isArray(body?.itemIds)
        ? body.itemIds.map((id: unknown) => Number(id)).filter((n: number) => !Number.isNaN(n))
        : [];
      if (itemIds.length === 0) {
        return NextResponse.json({ error: 'Valid itemIds are required.' }, { status: 400 });
      }

      const rawRegDeadline = body?.regDeadline ?? null;
      const rawFineDeadline = body?.fineDeadline ?? null;

      const { data, error } = await auth.db
        .from('events')
        .update({
          reg_deadline: rawRegDeadline,
          fine_deadline: rawFineDeadline || rawRegDeadline,
        })
        .in('item_id', itemIds)
        .select();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, data });
    }

    if (action === 'create_announcement') {
      const payload = body?.payload;
      if (!payload || typeof payload !== 'object') {
        return NextResponse.json({ error: 'Invalid announcement payload.' }, { status: 400 });
      }
      const { data, error } = await auth.db
        .from('announcements')
        .insert(payload)
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      revalidateTag('public-announcements', { expire: 0 });
      revalidateTag('public-snapshot', { expire: 0 });
      return NextResponse.json({ success: true, data });
    }

    if (action === 'delete_announcement') {
      const id = String(body?.id ?? '').trim();
      if (!id) return NextResponse.json({ error: 'Valid announcement id is required.' }, { status: 400 });
      const { error } = await auth.db.from('announcements').delete().eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      revalidateTag('public-announcements', { expire: 0 });
      revalidateTag('public-snapshot', { expire: 0 });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
