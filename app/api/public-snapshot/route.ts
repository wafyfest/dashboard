import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { getSupervisorDb, isSupervisorDbConfigured } from '@/lib/supervisorDb';
import { resolveStudentNamesByChest } from '@/lib/server/resolveStudentNames';
import { fetchAllPublishedResults } from '@/lib/server/supabasePagination';

export const runtime = 'nodejs';

function getAnonSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceKey || serviceKey === 'your-service-role-key') return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const getCachedPublicSnapshot = unstable_cache(
  async () => {
    const supabase =
      getServiceSupabase() ||
      (isSupervisorDbConfigured() ? getSupervisorDb() : null) ||
      getAnonSupabase();
    if (!supabase) {
      return {
        festSettings: null,
        deadlines: [],
        colleges: [],
        items: [],
        stages: [],
        schedules: [],
        results: [],
        pointsMatrix: [],
        announcements: [],
      };
    }

    const [
      festRes,
      dlRes,
      colRes,
      evtRes,
      stgRes,
      schRes,
      resRes,
      pmRes,
      annRes,
    ] = await Promise.allSettled([
      supabase.from('fest_settings').select('*').limit(1).maybeSingle(),
      supabase.from('event_deadline_settings').select('*'),
      supabase.from('colleges').select('*').order('affl_no', { ascending: true }),
      supabase.from('events').select('*').order('item_code', { ascending: true }),
      supabase.from('stages').select('id, stage_number, name, location'),
      supabase.from('schedules').select('*'),
      fetchAllPublishedResults(
        supabase,
        'id, item_id, college_affl_no, chest_no, mark_percentage, grade, rank, points, published, best_in_fest, created_at'
      ),
      supabase.from('points_matrix').select('*'),
      supabase
        .from('announcements')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
    ]);

    let festSettings =
      festRes.status === 'fulfilled' ? festRes.value.data ?? null : null;
    if (
      festSettings &&
      festSettings.replacement_fee !== undefined &&
      festSettings.replacement_fee !== null
    ) {
      festSettings = {
        ...festSettings,
        replacement_fee: Number(festSettings.replacement_fee),
      };
    }

    const rawResults =
      resRes.status === 'fulfilled' && Array.isArray(resRes.value.data)
        ? resRes.value.data
        : [];
    const itemsList =
      evtRes.status === 'fulfilled' && Array.isArray(evtRes.value.data)
        ? evtRes.value.data
        : [];
    const itemsById = new Map<number, Record<string, unknown>>(
      itemsList.map((ev: Record<string, unknown>) => [Number(ev.item_id), ev])
    );

    const nameClient = supabase;
    const publishedResults = rawResults.filter((r) => r.published);
    const groupItemIds = Array.from(
      new Set(
        publishedResults
          .map((r) => Number(r.item_id))
          .filter((iid) => {
            const ev = itemsById.get(iid);
            return ev && (ev.point_type === 'group' || ev.item_type === 'Group');
          })
      )
    );

    // Fetch group event participants so public/student portal can show all team member names
    let groupRegRows: Array<Record<string, unknown>> = [];
    if (groupItemIds.length > 0) {
      const [gRegRes, gLateRes] = await Promise.all([
        nameClient
          .from('registrations')
          .select('item_id, college_affl_no, chest_no, cic_no, screening_status')
          .in('item_id', groupItemIds),
        nameClient
          .from('late_registrations')
          .select('item_id, college_affl_no, chest_no, cic_no')
          .in('item_id', groupItemIds),
      ]);
      groupRegRows = [
        ...(Array.isArray(gRegRes.data) ? gRegRes.data : []),
        ...(Array.isArray(gLateRes.data) ? gLateRes.data : []),
      ];
    }

    const chestNos = [
      ...publishedResults.filter((r) => r.chest_no).map((r) => String(r.chest_no).trim()),
      ...groupRegRows.filter((r) => r.chest_no).map((r) => String(r.chest_no).trim()),
    ];
    const groupCics = Array.from(
      new Set(
        groupRegRows
          .map((r) => Number(r.cic_no))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );

    const [studentNamesByChest, cicStudentsRes] = await Promise.all([
      resolveStudentNamesByChest(nameClient, chestNos),
      groupCics.length > 0
        ? nameClient.from('students').select('cic_no, name').in('cic_no', groupCics)
        : Promise.resolve({ data: [] }),
    ]);

    const nameByCic = new Map<number, string>();
    for (const s of cicStudentsRes.data || []) {
      const nm = String(s.name || '').trim();
      if (s.cic_no != null && nm) nameByCic.set(Number(s.cic_no), nm);
    }

    // Group participant names keyed by `${item_id}:${college_affl_no}`
    const groupNamesByKey = new Map<string, string[]>();
    for (const reg of groupRegRows) {
      const iid = Number(reg.item_id);
      const affl = Number(reg.college_affl_no);
      if (!Number.isFinite(iid) || !Number.isFinite(affl)) continue;
      const ev = itemsById.get(iid);
      if (ev?.is_screening && reg.screening_status && reg.screening_status !== 'qualified') {
        continue;
      }
      const cic = Number(reg.cic_no);
      const ch = String(reg.chest_no || '').trim();
      const stuName =
        (Number.isFinite(cic) && nameByCic.get(cic)) ||
        (ch ? studentNamesByChest.get(ch) : undefined);
      if (!stuName) continue;
      const k = `${iid}:${affl}`;
      const list = groupNamesByKey.get(k) || [];
      if (!list.includes(stuName)) list.push(stuName);
      groupNamesByKey.set(k, list);
    }

    const dedupedMap = new Map<string, Record<string, unknown>>();
    for (const res of publishedResults) {
      const cleanChest = String(res.chest_no || '').trim().toUpperCase();
      const rawChest = String(res.chest_no || '').trim();
      const iid = Number(res.item_id);
      const affl = res.college_affl_no ? Number(res.college_affl_no) : null;
      const ev = itemsById.get(iid);
      const isGroup = Boolean(ev && (ev.point_type === 'group' || ev.item_type === 'Group'));
      const groupList = isGroup && affl != null ? groupNamesByKey.get(`${iid}:${affl}`) : undefined;
      const resolvedName =
        (groupList && groupList.length > 0 ? groupList.join(', ') : null) ||
        (rawChest ? (studentNamesByChest.get(rawChest) ?? null) : null);

      const key = cleanChest
        ? `${res.item_id}:chest:${cleanChest}`
        : `${res.item_id}:col:${res.college_affl_no ?? res.id}`;
      dedupedMap.set(key, {
        ...res,
        code_letter: null,
        student_name: resolvedName,
        item_id: iid,
        college_affl_no: affl,
        mark_percentage: res.mark_percentage !== null ? Number(res.mark_percentage) : null,
        rank: res.rank !== null ? Number(res.rank) : null,
        points: res.points !== null ? Number(res.points) : 0,
        published: Boolean(res.published),
      });
    }

    return {
      festSettings,
      deadlines:
        dlRes.status === 'fulfilled' && Array.isArray(dlRes.value.data)
          ? dlRes.value.data
          : [],
      colleges:
        colRes.status === 'fulfilled' && Array.isArray(colRes.value.data)
          ? colRes.value.data
          : [],
      items:
        evtRes.status === 'fulfilled' && Array.isArray(evtRes.value.data)
          ? evtRes.value.data
          : [],
      stages:
        stgRes.status === 'fulfilled' && Array.isArray(stgRes.value.data)
          ? stgRes.value.data
          : [],
      schedules:
        schRes.status === 'fulfilled' && Array.isArray(schRes.value.data)
          ? schRes.value.data
          : [],
      results: Array.from(dedupedMap.values()),
      pointsMatrix:
        pmRes.status === 'fulfilled' && Array.isArray(pmRes.value.data)
          ? pmRes.value.data
          : [],
      announcements:
        annRes.status === 'fulfilled' && Array.isArray(annRes.value.data)
          ? annRes.value.data
          : [],
    };
  },
  ['public-snapshot-v2'],
  { revalidate: 60, tags: ['public-snapshot'] }
);

export async function GET() {
  try {
    const data = await getCachedPublicSnapshot();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load public snapshot';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
