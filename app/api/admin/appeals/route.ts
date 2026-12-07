import { NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  try {
    const auth = await requireServerRole(['admin', 'convenor']);
    if (!auth.ok) return auth.response;

    // 1. Fetch only needed appeal columns and minimal fest_settings name
    const [appealsRes, settingsRes] = await Promise.all([
      auth.db
        .from('appeals')
        .select(
          'id, college_affl_no, phase, item_id, chest_no, code_letter, appeal_description, reason_for_appeal, transaction_number, fee_receipt_url, team_manager_name, mobile_number, acknowledgment, fee_amount, is_paid, paid_at, payment_id, is_waived, waived_at, current_status, admin_remarks, created_at'
        )
        .order('created_at', { ascending: false }),
      auth.db.from('fest_settings').select('id, fest_name, appeal_locked').limit(1).maybeSingle(),
    ]);

    if (appealsRes.error) {
      return NextResponse.json({ error: appealsRes.error.message }, { status: 500 });
    }

    const appealRows = appealsRes.data || [];
    const festSettings = settingsRes.data || null;

    if (appealRows.length === 0) {
      return NextResponse.json({ appeals: [], festSettings });
    }

    // 2. Collect only the unique IDs actually referenced by these appeals
    const itemIdSet = new Set<number>();
    const afflNoSet = new Set<number>();
    const numericChestSet = new Set<number>();
    const uuidChestSet = new Set<string>();

    appealRows.forEach((a: any) => {
      const itemId = Number(a.item_id);
      if (Number.isInteger(itemId) && itemId > 0) itemIdSet.add(itemId);

      const afflNo = Number(a.college_affl_no);
      if (Number.isInteger(afflNo) && afflNo > 0) afflNoSet.add(afflNo);

      const rawChest = String(a.chest_no ?? '').trim();
      if (rawChest) {
        if (UUID_REGEX.test(rawChest)) {
          uuidChestSet.add(rawChest);
        } else {
          const stripped = rawChest.replace(/^(ST-|CH-)/i, '').trim();
          if (/^\d+$/.test(stripped)) {
            const num = Number(stripped);
            if (Number.isSafeInteger(num) && num > 0) {
              numericChestSet.add(num);
            }
          }
        }
      }
    });

    const itemIds = Array.from(itemIdSet);
    const afflNos = Array.from(afflNoSet);
    const numericChests = Array.from(numericChestSet);
    const uuidChests = Array.from(uuidChestSet);

    // 3. Query only matching events, colleges, and chest_no mappings
    const [eventsRes, collegesRes, chestMapRes] = await Promise.all([
      itemIds.length > 0
        ? auth.db
            .from('events')
            .select('item_id, item_code, name_eng, name_mal, phase, mode, point_type')
            .in('item_id', itemIds)
        : Promise.resolve({ data: [], error: null }),
      afflNos.length > 0
        ? auth.db
            .from('colleges')
            .select('affl_no, name, short_name, place, team_manager_name, team_manager_phone')
            .in('affl_no', afflNos)
        : Promise.resolve({ data: [], error: null }),
      numericChests.length > 0
        ? auth.db
            .from('chest_no')
            .select('cic_no, chest_no, college_affl_no')
            .in('chest_no', numericChests)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const chestToCic = new Map<string, string>();
    const candidateCicSet = new Set<number>(numericChests);
    (chestMapRes.data || []).forEach((row: any) => {
      const chestStr = String(row.chest_no ?? '').trim();
      const cicStr = String(row.cic_no ?? '').trim();
      if (chestStr && cicStr) {
        chestToCic.set(chestStr, cicStr);
      }
      const cicNum = Number(row.cic_no);
      if (Number.isSafeInteger(cicNum) && cicNum > 0) {
        candidateCicSet.add(cicNum);
      }
    });

    const candidateCics = Array.from(candidateCicSet);

    // 4. Query only the referenced students (by resolved cic_no or UUID)
    const [studentsByCicRes, studentsByIdRes] = await Promise.all([
      candidateCics.length > 0
        ? auth.db
            .from('students')
            .select('id, name, cic_no, college_affl_no, class, phase')
            .in('cic_no', candidateCics)
        : Promise.resolve({ data: [], error: null }),
      uuidChests.length > 0
        ? auth.db
            .from('students')
            .select('id, name, cic_no, college_affl_no, class, phase')
            .in('id', uuidChests)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const eventById = new Map<number, any>();
    (eventsRes.data || []).forEach((e: any) => {
      eventById.set(Number(e.item_id), e);
    });

    const collegeByAffl = new Map<number, any>();
    (collegesRes.data || []).forEach((c: any) => {
      collegeByAffl.set(Number(c.affl_no), c);
    });

    const studentById = new Map<string, any>();
    const studentByCic = new Map<string, any>();
    [...(studentsByCicRes.data || []), ...(studentsByIdRes.data || [])].forEach((s: any) => {
      if (s.id) studentById.set(String(s.id), s);
      if (s.cic_no != null) {
        const cicStr = String(s.cic_no).trim();
        const afflKey = `${Number(s.college_affl_no || 0)}:${cicStr}`;
        studentByCic.set(afflKey, s);
        if (!studentByCic.has(cicStr)) {
          studentByCic.set(cicStr, s);
        }
      }
    });

    const enrichedAppeals = appealRows.map((a: any) => {
      const item = eventById.get(Number(a.item_id)) || null;
      const afflNo = a.college_affl_no != null ? Number(a.college_affl_no) : null;
      const rawChest = String(a.chest_no ?? '').trim();
      const strippedChest = rawChest.replace(/^(ST-|CH-)/i, '').trim();

      let student: any = null;
      if (rawChest) {
        if (UUID_REGEX.test(rawChest)) {
          student = studentById.get(rawChest) || null;
        } else {
          const mappedCic = chestToCic.get(strippedChest) || strippedChest;
          if (afflNo) {
            student = studentByCic.get(`${afflNo}:${mappedCic}`) || null;
          }
          if (!student) {
            student = studentByCic.get(mappedCic) || null;
          }
        }
      }

      const resolvedAffl = afflNo ?? (student?.college_affl_no != null ? Number(student.college_affl_no) : null);
      const college = resolvedAffl ? collegeByAffl.get(resolvedAffl) || null : null;

      return {
        ...a,
        college_affl_no: resolvedAffl,
        reason: a.reason_for_appeal,
        status: a.current_status,
        participant_name: student?.name || null,
        student: student
          ? {
              ...student,
              chest_no: /^\d+$/.test(strippedChest) ? strippedChest : undefined,
            }
          : null,
        item,
        college,
      };
    });

    return NextResponse.json({
      appeals: enrichedAppeals,
      festSettings,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to load appeals.' },
      { status: 500 }
    );
  }
}
