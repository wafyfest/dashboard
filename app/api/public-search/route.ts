import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { getClientIp, rateLimit, rateLimitHeaders } from '@/lib/rateLimit';

export const runtime = 'nodejs';

const SEARCH_RATE_LIMIT = 60;
const SEARCH_WINDOW_MS = 60_000;

function getMainSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  const key =
    serviceKey && serviceKey !== 'your-service-role-key' ? serviceKey : anonKey;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SupabaseClientType = NonNullable<ReturnType<typeof getMainSupabase>>;

async function resolveStudentNamesByChest(
  supabase: SupabaseClientType,
  rawChestNos: string[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const chestNos = Array.from(new Set(rawChestNos.map((c) => c.trim()).filter(Boolean)));
  if (chestNos.length === 0) return result;

  const chestToCic = new Map<string, string>();
  const candidateCics = new Set<number>();
  const uuidChests: string[] = [];

  const { data: chestRows } = await supabase
    .from('chest_no')
    .select('chest_no, cic_no')
    .in('chest_no', chestNos);

  for (const row of chestRows || []) {
    const ch = String(row.chest_no ?? '').trim();
    const cicNum = Number(row.cic_no);
    if (ch && Number.isFinite(cicNum) && cicNum > 0) {
      chestToCic.set(ch, String(cicNum));
      candidateCics.add(cicNum);
    }
  }

  for (const ch of chestNos) {
    if (UUID_RE.test(ch)) {
      uuidChests.push(ch);
      continue;
    }
    const stripped = ch.replace(/^(ST-|CH-)/i, '');
    if (/^\d+$/.test(stripped)) {
      const n = Number(stripped);
      if (Number.isFinite(n) && n > 0) candidateCics.add(n);
    }
  }

  const [byCicRes, byIdRes] = await Promise.all([
    candidateCics.size > 0
      ? supabase.from('students').select('id, name, cic_no').in('cic_no', Array.from(candidateCics))
      : Promise.resolve({ data: [] }),
    uuidChests.length > 0
      ? supabase.from('students').select('id, name, cic_no').in('id', uuidChests)
      : Promise.resolve({ data: [] }),
  ]);

  const nameByCic = new Map<string, string>();
  const nameById = new Map<string, string>();
  for (const s of [...(byCicRes.data || []), ...(byIdRes.data || [])]) {
    const name = String(s.name || '').trim();
    if (!name) continue;
    if (s.id) nameById.set(String(s.id), name);
    if (s.cic_no != null) nameByCic.set(String(s.cic_no).trim(), name);
  }

  for (const ch of chestNos) {
    const mappedCic = chestToCic.get(ch);
    if (mappedCic && nameByCic.has(mappedCic)) {
      result.set(ch, nameByCic.get(mappedCic)!);
      continue;
    }
    if (nameById.has(ch)) {
      result.set(ch, nameById.get(ch)!);
      continue;
    }
    const stripped = ch.replace(/^(ST-|CH-)/i, '');
    if (nameByCic.has(stripped)) {
      result.set(ch, nameByCic.get(stripped)!);
    }
  }

  return result;
}

const getCachedLookups = unstable_cache(
  async () => {
    const supabase = getMainSupabase();
    if (!supabase) {
      return {
        colleges: [] as Array<{ affl_no: number; name: string }>,
        events: [] as Array<{
          item_id: number;
          name: string;
          category: string;
          phase: string;
          mode: string;
        }>,
      };
    }

    const [collegesRes, eventsRes] = await Promise.all([
      supabase.from('colleges').select('affl_no, name, short_name'),
      supabase.from('events').select('item_id, item_code, name_eng, name_mal, category, phase, mode'),
    ]);

    const colleges = (collegesRes.data || []).map((c) => ({
      affl_no: Number(c.affl_no),
      name: String(c.name || c.short_name || `AFF-${c.affl_no}`),
    }));

    const events = (eventsRes.data || []).map((ev) => ({
      item_id: Number(ev.item_id),
      name: String(ev.name_eng || ev.name_mal || ev.item_code || `Event #${ev.item_id}`),
      category: String(ev.category || ''),
      phase: String(ev.phase || ''),
      mode: String(ev.mode || ''),
    }));

    return { colleges, events };
  },
  ['public-search-lookups-v2'],
  { revalidate: 60, tags: ['public-search-lookups'] }
);

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = rateLimit({
      key: `public-search:${ip}`,
      limit: SEARCH_RATE_LIMIT,
      windowMs: SEARCH_WINDOW_MS,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many search requests. Please slow down.' },
        { status: 429, headers: rateLimitHeaders(rl, SEARCH_RATE_LIMIT) }
      );
    }

    const supabase = getMainSupabase();
    if (!supabase) {
      return NextResponse.json({
        hasAnyPublished: false,
        latestResults: [],
        events: [],
        participants: [],
      });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();

    // Load cached lookup tables (colleges + events)
    const lookups = await getCachedLookups();

    const collegeMap = new Map<number, string>();
    for (const c of lookups.colleges) {
      collegeMap.set(c.affl_no, c.name);
    }

    const eventMap = new Map<
      number,
      { item_id: number; name: string; category: string; phase: string; mode: string }
    >();
    for (const ev of lookups.events) {
      eventMap.set(ev.item_id, ev);
    }

    // ─── Default Mode: Return published summary across newly published events ───
    if (!q) {
      const { data: pubRows } = await supabase
        .from('results')
        .select('id, item_id, college_affl_no, chest_no, rank, grade, points')
        .eq('published', true)
        .order('id', { ascending: false })
        .limit(200);

      const rows = pubRows || [];
      if (rows.length === 0) {
        return NextResponse.json(
          {
            hasAnyPublished: false,
            latestResults: [],
            events: [],
            participants: [],
          },
          { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
        );
      }

      // Group rows by item_id preserving newest-published event order,
      // and sort each event's rows by place (Rank 1, 2, 3... then grades).
      const eventOrder: number[] = [];
      const rowsByEvent = new Map<number, typeof rows>();
      for (const r of rows) {
        const itemId = Number(r.item_id);
        if (!rowsByEvent.has(itemId)) {
          eventOrder.push(itemId);
          rowsByEvent.set(itemId, []);
        }
        rowsByEvent.get(itemId)!.push(r);
      }

      const gradeOrder = (g: string | null) => {
        const up = String(g || '').trim().toUpperCase();
        if (up === 'A') return 1;
        if (up === 'B') return 2;
        if (up === 'C') return 3;
        return 9;
      };

      for (const list of rowsByEvent.values()) {
        list.sort((a, b) => {
          const ra = a.rank && Number(a.rank) > 0 ? Number(a.rank) : 999;
          const rb = b.rank && Number(b.rank) > 0 ? Number(b.rank) : 999;
          if (ra !== rb) return ra - rb;
          return gradeOrder(a.grade) - gradeOrder(b.grade);
        });
      }

      // Round-robin across newly published events so new events appear in the summary
      const summaryRows: typeof rows = [];
      let pass = 0;
      while (summaryRows.length < 8) {
        let addedInPass = false;
        for (const itemId of eventOrder) {
          const list = rowsByEvent.get(itemId) || [];
          if (pass < list.length) {
            summaryRows.push(list[pass]);
            addedInPass = true;
            if (summaryRows.length >= 8) break;
          }
        }
        if (!addedInPass) break;
        pass++;
      }

      const chestNos = Array.from(
        new Set(summaryRows.map((r) => String(r.chest_no || '').trim()).filter(Boolean))
      );
      const studentByChest = await resolveStudentNamesByChest(supabase, chestNos);

      const latestResults = summaryRows.map((r) => {
        const ev = eventMap.get(Number(r.item_id));
        const chest = String(r.chest_no || '').trim();
        return {
          id: String(r.id),
          eventName: ev?.name || `Event #${r.item_id}`,
          category: ev?.category || '',
          winnerName:
            studentByChest.get(chest) ||
            (chest && !/^TEAM-/i.test(chest) ? `Chest #${chest}` : 'Team Entry'),
          collegeName: collegeMap.get(Number(r.college_affl_no)) || `AFF-${r.college_affl_no}`,
          rank: r.rank ? Number(r.rank) : null,
          grade: String(r.grade || ''),
          points: Number(r.points || 0),
        };
      });

      return NextResponse.json(
        {
          hasAnyPublished: true,
          latestResults,
          events: [],
          participants: [],
        },
        { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
      );
    }

    // ─── Search Mode: Match Events & Participants ───
    const lowerQ = q.toLowerCase();
    const matchedEvents = Array.from(eventMap.values())
      .filter((ev) => ev.name.toLowerCase().includes(lowerQ))
      .slice(0, 6);

    const strippedNumQ = q.replace(/^(ST-|CH-)/i, '');
    const numericQ = /^\d+$/.test(strippedNumQ) ? Number(strippedNumQ) : null;

    const [byNameRes, byCicRes, byChestRes] = await Promise.all([
      supabase
        .from('students')
        .select('id, name, cic_no, college_affl_no, phase')
        .ilike('name', `%${q}%`)
        .limit(6),
      numericQ !== null && Number.isSafeInteger(numericQ)
        ? supabase
            .from('students')
            .select('id, name, cic_no, college_affl_no, phase')
            .eq('cic_no', numericQ)
            .limit(6)
        : Promise.resolve({ data: [] }),
      supabase
        .from('chest_no')
        .select('cic_no, chest_no')
        .ilike('chest_no', `%${q}%`)
        .limit(6),
    ]);

    const chestLookupCics = Array.from(
      new Set(
        (byChestRes.data || [])
          .map((r) => Number(r.cic_no))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );
    const byChestStudentsRes =
      chestLookupCics.length > 0
        ? await supabase
            .from('students')
            .select('id, name, cic_no, college_affl_no, phase')
            .in('cic_no', chestLookupCics)
            .limit(6)
        : { data: [] };

    const seenStudentIds = new Set<string>();
    const studentsList: Array<{
      id: string;
      name: string;
      cic_no: number | string | null;
      college_affl_no: number | null;
      phase: string | null;
    }> = [];
    for (const s of [
      ...(byNameRes.data || []),
      ...(byCicRes.data || []),
      ...(byChestStudentsRes.data || []),
    ]) {
      const sid = String(s.id);
      if (!seenStudentIds.has(sid)) {
        seenStudentIds.add(sid);
        studentsList.push(s);
        if (studentsList.length >= 6) break;
      }
    }

    // Batched fetch for matched events (avoids N+1 queries)
    const matchedEventIds = matchedEvents.map((ev) => ev.item_id);
    const eventRegCounts = new Map<number, number>();
    const eventPublishedRows = new Map<
      number,
      Array<{
        id: number;
        item_id: number;
        college_affl_no: number | null;
        chest_no: string | null;
        rank: number | null;
        grade: string | null;
        points: number | null;
      }>
    >();
    let nameByChest = new Map<string, string>();

    if (matchedEventIds.length > 0) {
      const [regCountsArr, batchedEventResults] = await Promise.all([
        Promise.all(
          matchedEventIds.map((id) =>
            supabase
              .from('registrations')
              .select('id', { count: 'exact', head: true })
              .eq('item_id', id)
              .then((res) => ({ id, count: res.count ?? 0 }))
          )
        ),
        supabase
          .from('results')
          .select('id, item_id, college_affl_no, chest_no, rank, grade, points')
          .in('item_id', matchedEventIds)
          .eq('published', true)
          .order('rank', { ascending: true }),
      ]);

      for (const rc of regCountsArr) {
        eventRegCounts.set(rc.id, rc.count);
      }

      const allEventChests = new Set<string>();
      for (const r of batchedEventResults.data || []) {
        const itemId = Number(r.item_id);
        const list = eventPublishedRows.get(itemId) || [];
        list.push(r);
        eventPublishedRows.set(itemId, list);
        const chest = String(r.chest_no || '').trim();
        if (chest) allEventChests.add(chest);
      }

      if (allEventChests.size > 0) {
        nameByChest = await resolveStudentNamesByChest(supabase, Array.from(allEventChests));
      }
    }

    const eventResults = matchedEvents.map((ev) => {
      const publishedRows = eventPublishedRows.get(ev.item_id) || [];
      return {
        ...ev,
        registeredCount: eventRegCounts.get(ev.item_id) ?? 0,
        isPublished: publishedRows.length > 0,
        winners: publishedRows.map((r) => {
          const chest = String(r.chest_no || '').trim();
          return {
            rank: r.rank ? Number(r.rank) : null,
            studentName: nameByChest.get(chest) || (chest ? `Chest #${chest}` : 'Team Entry'),
            chestNo: chest,
            collegeName:
              collegeMap.get(Number(r.college_affl_no)) || `AFF-${r.college_affl_no}`,
            grade: String(r.grade || ''),
            points: Number(r.points || 0),
          };
        }),
      };
    });

    // Batched fetch for matched participants
    const studentCics = Array.from(
      new Set(
        studentsList
          .map((st) => Number(st.cic_no))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );

    const chestByCic = new Map<string, string>();
    if (studentCics.length > 0) {
      const { data: stuChestRows } = await supabase
        .from('chest_no')
        .select('cic_no, chest_no')
        .in('cic_no', studentCics);
      for (const row of stuChestRows || []) {
        if (row.cic_no != null && row.chest_no != null) {
          chestByCic.set(String(row.cic_no).trim(), String(row.chest_no).trim());
        }
      }
    }

    const lookupResultKeys = new Set<string>();
    for (const st of studentsList) {
      const cicStr = st.cic_no != null ? String(st.cic_no).trim() : '';
      const mappedChest = cicStr ? chestByCic.get(cicStr) : undefined;
      if (mappedChest) lookupResultKeys.add(mappedChest);
      if (cicStr) {
        lookupResultKeys.add(cicStr);
        lookupResultKeys.add(`ST-${cicStr}`);
        lookupResultKeys.add(`CH-${cicStr}`);
      }
      if (st.id) lookupResultKeys.add(String(st.id));
    }

    const regsByCic = new Map<string, number[]>();
    const resultsByKey = new Map<
      string,
      Map<number, { rank: number | null; grade: string; points: number }>
    >();

    if (studentCics.length > 0) {
      const [batchedRegs, batchedStuRes] = await Promise.all([
        supabase
          .from('registrations')
          .select('cic_no, item_id')
          .in('cic_no', studentCics),
        lookupResultKeys.size > 0
          ? supabase
              .from('results')
              .select('chest_no, item_id, rank, grade, points')
              .in('chest_no', Array.from(lookupResultKeys))
              .eq('published', true)
          : Promise.resolve({ data: [] }),
      ]);

      for (const r of batchedRegs.data || []) {
        const cicStr = r.cic_no != null ? String(r.cic_no).trim() : '';
        if (!cicStr || !r.item_id) continue;
        const arr = regsByCic.get(cicStr) || [];
        arr.push(Number(r.item_id));
        regsByCic.set(cicStr, arr);
      }

      for (const r of batchedStuRes.data || []) {
        const chest = String(r.chest_no || '').trim();
        if (!chest) continue;
        const map = resultsByKey.get(chest) || new Map();
        map.set(Number(r.item_id), {
          rank: r.rank ? Number(r.rank) : null,
          grade: String(r.grade || ''),
          points: Number(r.points || 0),
        });
        resultsByKey.set(chest, map);
      }
    }

    const participantResults = studentsList.map((st) => {
      const cicStr = st.cic_no != null ? String(st.cic_no).trim() : '';
      const chest = (cicStr && chestByCic.get(cicStr)) || '';
      const resByItem =
        (chest && resultsByKey.get(chest)) ||
        (cicStr && resultsByKey.get(cicStr)) ||
        (cicStr && resultsByKey.get(`ST-${cicStr}`)) ||
        (cicStr && resultsByKey.get(`CH-${cicStr}`)) ||
        resultsByKey.get(String(st.id)) ||
        new Map();
      const uniqueItemIds = Array.from(
        new Set((cicStr ? regsByCic.get(cicStr) : []) || [])
      );

      return {
        id: String(st.id),
        name: String(st.name || ''),
        cic_no: st.cic_no ? String(st.cic_no) : null,
        chest_no: chest || null,
        phase: String(st.phase || ''),
        collegeName:
          collegeMap.get(Number(st.college_affl_no)) || `AFF-${st.college_affl_no}`,
        events: uniqueItemIds.map((itemId) => {
          const ev = eventMap.get(itemId);
          const pub = resByItem.get(itemId);
          return {
            item_id: itemId,
            eventName: ev?.name || `Event #${itemId}`,
            category: ev?.category || '',
            isPublished: Boolean(pub),
            rank: pub?.rank ?? null,
            grade: pub?.grade ?? '',
            points: pub?.points ?? 0,
          };
        }),
      };
    });

    return NextResponse.json(
      {
        hasAnyPublished: true,
        latestResults: [],
        events: eventResults,
        participants: participantResults,
      },
      { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Search failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
