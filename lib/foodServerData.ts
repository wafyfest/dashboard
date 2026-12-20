import type { SupabaseClient } from '@supabase/supabase-js';
import {
  FEST_DAY_1,
  FEST_DAY_2,
  FestFoodDate,
  FoodCollegeCard,
  FoodParticipant,
  MealType,
} from './foodUtils';

function toIstDateString(raw: string | null | undefined): string {
  if (!raw) return '';
  const str = String(raw).trim();
  // Fast path if already YYYY-MM-DD...
  if (/^\d{4}-\d{2}-\d{2}/.test(str) && !str.includes('T')) {
    return str.slice(0, 10);
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Builds the indexed day-filtered Food Supply roster from Main Supabase:
 * - Filters participants strictly to those scheduled on `date` (Day 1 or Day 2)
 * - On Day 2, also includes Day-1-only students from colleges enabled in `food_day2_stayover_colleges`
 * - Joins each college's 3 key coordinators (Staff Coordinator, Team Manager, Asst Team Manager)
 * - Merges served status from `food_servings` for `(date, meal)`
 */
export async function getFoodDayRoster(
  db: SupabaseClient,
  date: FestFoodDate,
  meal: MealType
) {
  const [schedulesRes, collegesRes, stayoverRes, servingsRes] = await Promise.all([
    db.from('schedules').select('item_id, starting'),
    db
      .from('colleges')
      .select(
        'affl_no, name, short_name, staff_coordinator_name, staff_coordinator_phone, team_manager_name, team_manager_phone, asst_team_manager_name, asst_team_manager_phone'
      )
      .order('affl_no', { ascending: true }),
    db.from('food_day2_stayover_colleges').select('affl_no, include_day1_students'),
    db
      .from('food_servings')
      .select('cic_no, served, served_at')
      .eq('fest_date', date)
      .eq('meal_type', meal),
  ]);

  const day1ItemIds = new Set<number>();
  const day2ItemIds = new Set<number>();

  for (const s of schedulesRes.data || []) {
    const dStr = toIstDateString(s.starting);
    const id = Number(s.item_id);
    if (!id) continue;
    if (dStr === FEST_DAY_1) day1ItemIds.add(id);
    else if (dStr === FEST_DAY_2) day2ItemIds.add(id);
  }

  const stayoverAffls = new Set<number>();
  for (const row of stayoverRes.data || []) {
    if (row.include_day1_students !== false) {
      stayoverAffls.add(Number(row.affl_no));
    }
  }

  const servedMap = new Map<string, { served: boolean; served_at: string | null }>();
  for (const row of servingsRes.data || []) {
    const key = String(row.cic_no || '').trim().toUpperCase();
    if (key) {
      servedMap.set(key, {
        served: Boolean(row.served),
        served_at: row.served_at || null,
      });
    }
  }

  // Determine which item_ids to query from registrations
  const targetItemIds =
    date === FEST_DAY_1
      ? Array.from(day1ItemIds)
      : Array.from(new Set([...day2ItemIds, ...(stayoverAffls.size > 0 ? day1ItemIds : [])]));

  // Fetch registrations for those items (paginated safely in chunks of 1000)
  // Note: registrations table identifies participants via cic_no / chest_no (not student_id).
  const day2Keys = new Set<string>();
  const day1Keys = new Set<string>();
  const activeAffls = new Set<number>();
  const chestByCic = new Map<string, string>();

  const normalizeKey = (val: unknown) =>
    String(val ?? '')
      .trim()
      .toUpperCase()
      .replace(/^ST-/, '');

  if (targetItemIds.length > 0) {
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data: regRows, error: regErr } = await db
        .from('registrations')
        .select('item_id, cic_no, chest_no, college_affl_no')
        .in('item_id', targetItemIds)
        .range(from, from + pageSize - 1);

      if (regErr || !regRows || regRows.length === 0) break;

      for (const r of regRows) {
        const itemId = Number(r.item_id);
        const affl = Number(r.college_affl_no);
        if (Number.isFinite(affl)) activeAffls.add(affl);

        const cicKey = normalizeKey(r.cic_no);
        const chestKey = normalizeKey(r.chest_no);
        if (cicKey && chestKey && !chestByCic.has(cicKey)) {
          chestByCic.set(cicKey, String(r.chest_no).trim());
        }
        const keys = [cicKey, chestKey].filter(Boolean);
        if (keys.length === 0) continue;

        for (const k of keys) {
          if (day2ItemIds.has(itemId)) day2Keys.add(k);
          if (day1ItemIds.has(itemId)) day1Keys.add(k);
        }
      }

      if (regRows.length < pageSize) break;
      from += pageSize;
    }
  }

  // Fetch students belonging to participating colleges (indexed by college_affl_no)
  const studentsByAffl = new Map<number, FoodParticipant[]>();
  const collegeNameMap = new Map<number, string>();
  for (const c of collegesRes.data || []) {
    collegeNameMap.set(Number(c.affl_no), String(c.name || `Campus ${c.affl_no}`));
  }

  const afflList = Array.from(activeAffls);
  if (afflList.length > 0) {
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data: studs, error: studErr } = await db
        .from('students')
        .select('id, name, cic_no, college_affl_no, phase')
        .in('college_affl_no', afflList)
        .range(from, from + pageSize - 1);

      if (studErr || !studs || studs.length === 0) break;

      for (const s of studs) {
        const affl = Number(s.college_affl_no);
        const sid = String(s.id);
        const cicRaw = String(s.cic_no || s.id).trim().toUpperCase();
        const cicNorm = normalizeKey(s.cic_no);
        const regChest = cicNorm ? chestByCic.get(cicNorm) : undefined;

        const isDay2Reg = Boolean(
          (cicNorm && day2Keys.has(cicNorm)) || (regChest && day2Keys.has(normalizeKey(regChest)))
        );
        const isDay1Reg = Boolean(
          (cicNorm && day1Keys.has(cicNorm)) || (regChest && day1Keys.has(normalizeKey(regChest)))
        );

        if (date === FEST_DAY_1 && !isDay1Reg) {
          continue;
        }
        // On Day 2, include if registered for Day 2 OR (registered for Day 1 AND college is stay-over)
        if (date === FEST_DAY_2 && !isDay2Reg && !(isDay1Reg && stayoverAffls.has(affl))) {
          continue;
        }

        const servInfo = servedMap.get(cicRaw);
        const participant: FoodParticipant = {
          student_id: sid,
          cic_no: cicRaw,
          chest_no: regChest || null,
          name: String(s.name || 'Student'),
          phase: String(s.phase || ''),
          college_affl_no: affl,
          college_name: collegeNameMap.get(affl) || `Campus AFF-${affl}`,
          served: servInfo?.served ?? false,
          served_at: servInfo?.served_at ?? null,
          is_stayover: date === FEST_DAY_2 && !isDay2Reg && isDay1Reg && stayoverAffls.has(affl),
        };

        const arr = studentsByAffl.get(affl) ?? [];
        arr.push(participant);
        studentsByAffl.set(affl, arr);
      }

      if (studs.length < pageSize) break;
      from += pageSize;
    }
  }

  const colleges: FoodCollegeCard[] = [];
  let totalParticipants = 0;
  let totalServed = 0;

  for (const c of collegesRes.data || []) {
    const affl = Number(c.affl_no);
    const collegeName = String(c.name || `Campus ${affl}`);
    const participants = (studentsByAffl.get(affl) ?? []).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    const rawCoords = [
      {
        code: 'SC',
        role: 'Staff Coordinator',
        name: c.staff_coordinator_name ? String(c.staff_coordinator_name).trim() : '',
        phone: c.staff_coordinator_phone ? String(c.staff_coordinator_phone) : null,
      },
      {
        code: 'TM',
        role: 'Team Manager',
        name: c.team_manager_name ? String(c.team_manager_name).trim() : '',
        phone: c.team_manager_phone ? String(c.team_manager_phone) : null,
      },
      {
        code: 'ATM',
        role: 'Asst. Team Manager',
        name: c.asst_team_manager_name ? String(c.asst_team_manager_name).trim() : '',
        phone: c.asst_team_manager_phone ? String(c.asst_team_manager_phone) : null,
      },
      {
        code: 'MC',
        role: 'Media Coordinator',
        name: 'Media Coordinator',
        phone: null,
      },
    ];

    const coordinators = rawCoords.map((rc) => {
      const staffKey = `STAFF-${affl}-${rc.code}`;
      const servInfo = servedMap.get(staffKey);
      return {
        staff_key: staffKey,
        role: rc.role,
        name: rc.name || 'Not assigned',
        phone: rc.phone,
        college_affl_no: affl,
        college_name: collegeName,
        served: servInfo?.served ?? false,
        served_at: servInfo?.served_at ?? null,
      };
    });

    const activeCoords = coordinators.filter((coord) => coord.name !== 'Not assigned');
    const servedParticipants = participants.filter((p) => p.served).length;
    const servedCoords = activeCoords.filter((coord) => coord.served).length;

    const hasDayParticipants = participants.length > 0;
    const totalCount = hasDayParticipants ? participants.length + activeCoords.length : 0;
    const servedCount = hasDayParticipants ? servedParticipants + servedCoords : 0;

    totalParticipants += totalCount;
    totalServed += servedCount;

    colleges.push({
      affl_no: affl,
      name: collegeName,
      short_name: String(c.short_name || `AFF-${affl}`),
      coordinators,
      participants,
      totalCount,
      servedCount,
      isStayOverEnabled: stayoverAffls.has(affl),
    });
  }

  return {
    date,
    meal,
    colleges,
    summary: {
      totalColleges: colleges.filter((c) => c.totalCount > 0).length,
      totalParticipants,
      totalServed,
      totalNotServed: Math.max(0, totalParticipants - totalServed),
    },
  };
}
