import { NextRequest, NextResponse } from 'next/server';
import { randomInt } from 'crypto';
import { requireServerRole } from '@/lib/serverAuth';
import { assertStageControllerAccess } from '@/lib/stageSession';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['admin', 'stage_controller'];

async function syncRegistrationCodeLetter(
  db: any,
  itemId: number,
  chestNo: string,
  codeField: 'code_letter' | 'round2_code_letter',
  codeLetter: string | null
): Promise<string | null> {
  const [{ error: regErr }, { error: lateErr }] = await Promise.all([
    db
      .from('registrations')
      .update({ [codeField]: codeLetter })
      .match({ item_id: itemId, chest_no: chestNo }),
    db
      .from('late_registrations')
      .update({ [codeField]: codeLetter })
      .match({ item_id: itemId, chest_no: chestNo }),
  ]);

  if (regErr) return regErr.message;

  // Ignore missing optional column on late_registrations
  if (lateErr && !lateErr.message?.includes(codeField)) {
    return lateErr.message;
  }

  return null;
}

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const action = body?.action as string;
    const itemId = Number(body?.itemId);

    if (!itemId || Number.isNaN(itemId)) {
      return NextResponse.json({ error: 'Valid itemId is required.' }, { status: 400 });
    }

    const stageGuard = await assertStageControllerAccess(req, auth, itemId);
    if (stageGuard) return stageGuard;

    if (action === 'assign') {
      const chestNo = String(body?.chestNo ?? '').trim().toUpperCase();
      const collegeAfflNo = Number(body?.collegeAfflNo);
      const round = Number(body?.round) === 2 ? 2 : 1;
      const isManual = Boolean(body?.manual);
      let codeLetter = String(body?.codeLetter ?? '').trim().toUpperCase();

      if (!chestNo || Number.isNaN(collegeAfflNo)) {
        return NextResponse.json({ error: 'Invalid code letter assignment payload.' }, { status: 400 });
      }

      // Fetch existing code_letters, registrations, late_registrations, and event metadata in parallel
      const [
        { data: existingCodes, error: codesErr },
        { data: itemRegs, error: regsErr },
        { data: lateRegs },
        { data: eventMeta },
      ] = await Promise.all([
        auth.db.from('code_letters').select('chest_no, college_affl_no, code_letter').eq('item_id', itemId).eq('round', round),
        auth.db
          .from('registrations')
          .select(
            round === 2
              ? 'chest_no, college_affl_no, round2_code_letter, round2_qualified, round2_attendance_status'
              : 'chest_no, college_affl_no, code_letter, round2_qualified, screening_status, attendance_status'
          )
          .eq('item_id', itemId),
        auth.db
          .from('late_registrations')
          .select(round === 2 ? 'chest_no, college_affl_no, round2_qualified, round2_attendance_status' : 'chest_no, college_affl_no, round2_qualified, screening_status, attendance_status')
          .eq('item_id', itemId),
        auth.db
          .from('events')
          .select('point_type, item_type, is_screening')
          .eq('item_id', itemId)
          .maybeSingle(),
      ]);

      if (codesErr) return NextResponse.json({ error: codesErr.message }, { status: 500 });
      if (regsErr) return NextResponse.json({ error: regsErr.message }, { status: 500 });

      const codeField = round === 2 ? 'round2_code_letter' : 'code_letter';
      const attField = round === 2 ? 'round2_attendance_status' : 'attendance_status';
      const rawRegs: any[] = [...(itemRegs || []), ...(lateRegs || [])];
      const allParticipantRegs = round === 2
        ? rawRegs.filter(r => Boolean(r.round2_qualified))
        : rawRegs.filter(r => !r.round2_qualified);

      const existingForChest: any = (existingCodes || []).find(
        (c: any) => String(c.chest_no ?? '').trim().toUpperCase() === chestNo && c.code_letter
      ) || ((itemRegs || []) as any[]).find(
        (r: any) => String(r.chest_no ?? '').trim().toUpperCase() === chestNo && r[codeField]
      );

      if (existingForChest && !isManual) {
        const lockedLetter = String(existingForChest.code_letter || existingForChest[codeField]).trim().toUpperCase();
        return NextResponse.json({ success: true, codeLetter: lockedLetter });
      }

      // Enforce attendance: only present students (and Round 2 qualified for Round 2) can be allotted a code letter
      const targetReg = allParticipantRegs.find(
        (r: any) => String(r.chest_no ?? '').trim().toUpperCase() === chestNo
      );
      if (round === 2 && !targetReg) {
        return NextResponse.json(
          { error: 'Participant is not marked as qualified for Round 2.' },
          { status: 400 }
        );
      }
      if (targetReg && targetReg[attField] !== 'present') {
        return NextResponse.json(
          { error: `Only Round ${round} Present students can be allotted a code letter. Mark attendance as Present first.` },
          { status: 400 }
        );
      }

      const usedLetters = new Set<string>();
      for (const c of existingCodes || []) {
        const cChest = String(c.chest_no ?? '').trim().toUpperCase();
        if (c.code_letter && (!isManual || cChest !== chestNo)) {
          usedLetters.add(String(c.code_letter).trim().toUpperCase());
        }
      }
      for (const r of (itemRegs || []) as any[]) {
        const rChest = String(r.chest_no ?? '').trim().toUpperCase();
        if (r[codeField] && (!isManual || rChest !== chestNo)) {
          usedLetters.add(String(r[codeField]).trim().toUpperCase());
        }
      }

      const isGroupEvent = eventMeta?.point_type === 'group' || eventMeta?.item_type === 'Group';
      const isScreening = Boolean(eventMeta?.is_screening);

      // Pool size: minimum 8 letters (A-H), incremented if total participants/colleges > 8 (not bound to present count)
      const scopedForPool = isScreening && round === 1
        ? allParticipantRegs.filter((r: any) => String(r.screening_status || '').trim().toLowerCase() === 'qualified')
        : allParticipantRegs;
      const uniqueParticipantKeys = new Set<string>();
      for (const r of scopedForPool) {
        const key = isGroupEvent && r.college_affl_no != null
          ? `col-${r.college_affl_no}`
          : (String(r.chest_no ?? '').trim().toUpperCase() || `col-${r.college_affl_no}`);
        uniqueParticipantKeys.add(key);
      }
      const poolSize = Math.max(8, uniqueParticipantKeys.size);

      const toLetter = (idx: number): string => {
        if (idx < 26) return String.fromCharCode(65 + idx);
        const first = String.fromCharCode(65 + Math.floor(idx / 26) - 1);
        const second = String.fromCharCode(65 + (idx % 26));
        return `${first}${second}`;
      };

      const validPoolLetters: string[] = [];
      for (let i = 0; i < poolSize; i++) {
        validPoolLetters.push(toLetter(i));
      }

      if (isManual) {
        if (!/^[A-Z]{1,3}$/.test(codeLetter)) {
          return NextResponse.json(
            { error: 'Manual code letter must be 1 to 3 letters (A-Z).' },
            { status: 400 }
          );
        }
        if (usedLetters.has(codeLetter)) {
          return NextResponse.json(
            { error: `Code letter "${codeLetter}" is already assigned to another participant.` },
            { status: 400 }
          );
        }
      } else if (!codeLetter || codeLetter === 'AUTO' || usedLetters.has(codeLetter) || !validPoolLetters.includes(codeLetter)) {
        const available = validPoolLetters.filter(l => !usedLetters.has(l));
        if (available.length === 0) {
          let extraIdx = poolSize;
          while (usedLetters.has(toLetter(extraIdx))) extraIdx++;
          available.push(toLetter(extraIdx));
        }
        // Fisher-Yates shuffle with crypto.randomInt, then pick random index
        for (let i = available.length - 1; i > 0; i--) {
          const j = randomInt(i + 1);
          [available[i], available[j]] = [available[j], available[i]];
        }
        codeLetter = available[randomInt(available.length)];
      }

      if (isManual) {
        const { error: delErr } = await auth.db
          .from('code_letters')
          .delete()
          .match({ item_id: itemId, chest_no: chestNo, round });

        if (delErr) {
          return NextResponse.json({ error: delErr.message }, { status: 500 });
        }
      }

      const [{ error: insErr }, syncErr] = await Promise.all([
        auth.db.from('code_letters').insert({
          item_id: itemId,
          college_affl_no: collegeAfflNo,
          chest_no: chestNo,
          code_letter: codeLetter,
          round,
        }),
        syncRegistrationCodeLetter(auth.db, itemId, chestNo, codeField, codeLetter),
      ]);

      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }
      if (syncErr) {
        return NextResponse.json({ error: syncErr }, { status: 500 });
      }

      return NextResponse.json({ success: true, codeLetter });
    }

    if (action === 'randomize_all') {
      const entries = Array.isArray(body?.entries) ? body.entries : [];

      const { error: delErr } = await auth.db
        .from('code_letters')
        .delete()
        .eq('item_id', itemId);

      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }

      if (entries.length > 0) {
        const cleanEntries = entries.map((e: Record<string, unknown>) => ({
          item_id: itemId,
          college_affl_no: Number(e.college_affl_no),
          chest_no: String(e.chest_no ?? '').trim().toUpperCase(),
          code_letter: String(e.code_letter ?? '').trim(),
        }));

        const { error: insErr } = await auth.db.from('code_letters').insert(cleanEntries);
        if (insErr) {
          return NextResponse.json({ error: insErr.message }, { status: 500 });
        }

        const updErrors = await Promise.all(
          cleanEntries.map((ins: { chest_no: string; code_letter: string }) =>
            syncRegistrationCodeLetter(auth.db, itemId, ins.chest_no, 'code_letter', ins.code_letter)
          )
        );
        const updErr = updErrors.find(Boolean);
        if (updErr) {
          return NextResponse.json({ error: updErr }, { status: 500 });
        }
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'assign_legacy') {
      const collegeAfflNo = Number(body?.collegeAfflNo);
      const codeLetter = String(body?.codeLetter ?? '').trim().toUpperCase();
      if (Number.isNaN(collegeAfflNo)) {
        return NextResponse.json({ error: 'Valid collegeAfflNo is required.' }, { status: 400 });
      }
      const { error } = await auth.db
        .from('registrations')
        .update({ code_letter: codeLetter })
        .match({ item_id: itemId, college_affl_no: collegeAfflNo });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    if (action === 'remove') {
      const chestNo = String(body?.chestNo ?? '').trim().toUpperCase();
      const round = Number(body?.round) === 2 ? 2 : 1;
      if (!chestNo) {
        return NextResponse.json({ error: 'chestNo is required.' }, { status: 400 });
      }

      const codeField = round === 2 ? 'round2_code_letter' : 'code_letter';
      const [{ error: delErr }, syncErr] = await Promise.all([
        auth.db
          .from('code_letters')
          .delete()
          .match({ item_id: itemId, chest_no: chestNo, round }),
        syncRegistrationCodeLetter(auth.db, itemId, chestNo, codeField, null),
      ]);

      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }
      if (syncErr) {
        return NextResponse.json({ error: syncErr }, { status: 500 });
      }

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
