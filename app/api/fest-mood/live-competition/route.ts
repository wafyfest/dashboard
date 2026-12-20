import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getMainSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    '';
  const key =
    serviceKey && serviceKey !== 'your-service-role-key' ? serviceKey : anonKey;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function toIstDate(raw: string | null | undefined): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export interface CompetitionParticipant {
  item_id: number;
  cic_no: string;
  chest_no: string;
  student_name: string;
  college_affl_no: number;
  college_name: string;
  cheer_count: number;
}

export interface CompetitionEvent {
  item_id: number;
  item_name: string;
  item_code: string;
  category: string;
  stage_number: number | null;
  starting: string;
  ending: string | null;
  fest_day: '2026-12-21' | '2026-12-22' | string;
  status: 'ON_GOING' | 'ENDED';
  participants: CompetitionParticipant[];
}

export async function GET() {
  const mainDb = getMainSupabase();
  if (!mainDb) {
    return NextResponse.json({
      ongoingEvents: [],
      finishedEvents: [],
      standing: [],
    });
  }

  const gameDb = getGameSupabaseAdmin();

  const [schedulesRes, itemsRes, collegesRes, cheersRes] = await Promise.all([
    mainDb
      .from('schedules')
      .select('item_id, stage_number, starting, ending, status, status_override')
      .order('starting', { ascending: true }),
    mainDb.from('items').select('id, name, code, category, phase'),
    mainDb.from('colleges').select('affl_no, name, short_name'),
    gameDb
      ? gameDb
          .from('participant_cheers')
          .select('item_id, cic_no, chest_no, student_name, college_affl_no, college_name, cheer_count')
      : Promise.resolve({ data: [], error: null }),
  ]);

  const nowMs = Date.now();
  const ongoingSchedules: Array<{
    item_id: number;
    stage_number: number | null;
    starting: string;
    ending: string | null;
    fest_day: string;
  }> = [];
  const finishedSchedules: Array<{
    item_id: number;
    stage_number: number | null;
    starting: string;
    ending: string | null;
    fest_day: string;
  }> = [];

  for (const s of schedulesRes.data || []) {
    const itemId = Number(s.item_id);
    if (!itemId) continue;

    const festDay = toIstDate(s.starting);
    const startMs = s.starting ? new Date(s.starting).getTime() : NaN;
    const endMs = s.ending ? new Date(s.ending).getTime() : NaN;
    const override = Boolean(s.status_override);
    const statusStr = String(s.status || '');

    let isOngoing = false;
    let isEnded = false;

    if (override) {
      isOngoing = statusStr === 'On_Going';
      isEnded = statusStr === 'Ended';
    } else {
      if (statusStr === 'On_Going') {
        isOngoing = true;
      } else if (statusStr === 'Ended') {
        isEnded = true;
      } else if (!Number.isNaN(startMs)) {
        if (!Number.isNaN(endMs) && nowMs > endMs) {
          isEnded = true;
        } else if (nowMs >= startMs && (Number.isNaN(endMs) || nowMs <= endMs)) {
          isOngoing = true;
        }
      }
    }

    if (isOngoing) {
      ongoingSchedules.push({
        item_id: itemId,
        stage_number: s.stage_number ?? null,
        starting: s.starting,
        ending: s.ending ?? null,
        fest_day: festDay,
      });
    } else if (isEnded && (festDay === '2026-12-21' || festDay === '2026-12-22')) {
      finishedSchedules.push({
        item_id: itemId,
        stage_number: s.stage_number ?? null,
        starting: s.starting,
        ending: s.ending ?? null,
        fest_day: festDay,
      });
    }
  }

  const targetItemIds = Array.from(
    new Set([
      ...ongoingSchedules.map((x) => x.item_id),
      ...finishedSchedules.map((x) => x.item_id),
    ])
  );

  // Build item & college lookup maps
  const itemMap = new Map<
    number,
    { name: string; code: string; category: string }
  >();
  for (const it of itemsRes.data || []) {
    itemMap.set(Number(it.id), {
      name: String(it.name || `Event ${it.id}`),
      code: String(it.code || ''),
      category: String(it.category || it.phase || ''),
    });
  }

  const collegeMap = new Map<number, string>();
  for (const c of collegesRes.data || []) {
    collegeMap.set(
      Number(c.affl_no),
      String(c.short_name || c.name || `AFF-${c.affl_no}`)
    );
  }

  // Cheer map keyed by `${item_id}:${cic_no}`
  const cheerMap = new Map<string, number>();
  for (const ch of cheersRes.data || []) {
    const key = `${Number(ch.item_id)}:${String(ch.cic_no || '').trim().toUpperCase()}`;
    cheerMap.set(key, Number(ch.cheer_count || 0));
  }

  // Fetch registrations + student names only if there are ongoing/finished items
  const participantsByItem = new Map<number, CompetitionParticipant[]>();

  if (targetItemIds.length > 0) {
    const regRowsAll: Array<{
      item_id: number;
      cic_no: string | number | null;
      chest_no: string | null;
      college_affl_no: number;
    }> = [];

    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data: regs } = await mainDb
        .from('registrations')
        .select('item_id, cic_no, chest_no, college_affl_no')
        .in('item_id', targetItemIds)
        .range(from, from + pageSize - 1);

      if (!regs || regs.length === 0) break;
      regRowsAll.push(...regs);
      if (regs.length < pageSize) break;
      from += pageSize;
    }

    const affls = Array.from(
      new Set(regRowsAll.map((r) => Number(r.college_affl_no)).filter(Number.isFinite))
    );
    const studentNameByCic = new Map<string, string>();

    if (affls.length > 0) {
      let sFrom = 0;
      while (true) {
        const { data: studs } = await mainDb
          .from('students')
          .select('cic_no, name')
          .in('college_affl_no', affls)
          .range(sFrom, sFrom + 999);
        if (!studs || studs.length === 0) break;
        for (const st of studs) {
          const k = String(st.cic_no || '').trim().toUpperCase();
          if (k) studentNameByCic.set(k, String(st.name || 'Participant'));
        }
        if (studs.length < 1000) break;
        sFrom += 1000;
      }
    }

    const seenPerItem = new Set<string>();
    for (const r of regRowsAll) {
      const itemId = Number(r.item_id);
      const cic = String(r.cic_no || r.chest_no || '')
        .trim()
        .toUpperCase()
        .replace(/^ST-/, '');
      if (!cic) continue;

      const dedupeKey = `${itemId}:${cic}`;
      if (seenPerItem.has(dedupeKey)) continue;
      seenPerItem.add(dedupeKey);

      const affl = Number(r.college_affl_no || 0);
      const participant: CompetitionParticipant = {
        item_id: itemId,
        cic_no: cic,
        chest_no: String(r.chest_no || cic),
        student_name: studentNameByCic.get(cic) || `Participant ${r.chest_no || cic}`,
        college_affl_no: affl,
        college_name: collegeMap.get(affl) || `AFF-${affl}`,
        cheer_count: cheerMap.get(dedupeKey) ?? 0,
      };

      const arr = participantsByItem.get(itemId) ?? [];
      arr.push(participant);
      participantsByItem.set(itemId, arr);
    }
  }

  const ongoingEvents: CompetitionEvent[] = ongoingSchedules.map((sch) => {
    const meta = itemMap.get(sch.item_id);
    const parts = [...(participantsByItem.get(sch.item_id) ?? [])].sort((a, b) =>
      a.chest_no.localeCompare(b.chest_no)
    );
    return {
      item_id: sch.item_id,
      item_name: meta?.name || `Programme #${sch.item_id}`,
      item_code: meta?.code || '',
      category: meta?.category || '',
      stage_number: sch.stage_number,
      starting: sch.starting,
      ending: sch.ending,
      fest_day: sch.fest_day,
      status: 'ON_GOING',
      participants: parts,
    };
  });

  const finishedEvents: CompetitionEvent[] = finishedSchedules.map((sch) => {
    const meta = itemMap.get(sch.item_id);
    const parts = [...(participantsByItem.get(sch.item_id) ?? [])].sort(
      (a, b) => b.cheer_count - a.cheer_count
    );
    return {
      item_id: sch.item_id,
      item_name: meta?.name || `Programme #${sch.item_id}`,
      item_code: meta?.code || '',
      category: meta?.category || '',
      stage_number: sch.stage_number,
      starting: sch.starting,
      ending: sch.ending,
      fest_day: sch.fest_day,
      status: 'ENDED',
      participants: parts,
    };
  });

  // Standing across ongoing events sorted by cheer_count DESC
  const standing = ongoingEvents
    .flatMap((ev) =>
      ev.participants.map((p) => ({
        ...p,
        item_name: ev.item_name,
      }))
    )
    .sort((a, b) => b.cheer_count - a.cheer_count)
    .slice(0, 30);

  return NextResponse.json(
    {
      ongoingEvents,
      finishedEvents,
      standing,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20',
      },
    }
  );
}
