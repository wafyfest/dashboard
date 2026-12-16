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
      supabase.from('events').select('item_id, name, name_eng, category, phase, mode'),
    ]);

    const colleges = (collegesRes.data || []).map((c) => ({
      affl_no: Number(c.affl_no),
      name: String(c.name || c.short_name || `AFF-${c.affl_no}`),
    }));

    const events = (eventsRes.data || []).map((ev) => ({
      item_id: Number(ev.item_id),
      name: String(ev.name_eng || ev.name || `Event #${ev.item_id}`),
      category: String(ev.category || ''),
      phase: String(ev.phase || ''),
      mode: String(ev.mode || ''),
    }));

    return { colleges, events };
  },
  ['public-search-lookups-v1'],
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

    // ─── Default Mode: Return latest published results (or empty if none) ───
    if (!q) {
      const { data: pubRows } = await supabase
        .from('results')
        .select('id, item_id, college_affl_no, chest_no, rank, grade, points')
        .eq('published', true)
        .order('id', { ascending: false })
        .limit(12);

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

      const chestNos = Array.from(
        new Set(rows.map((r) => String(r.chest_no || '').trim()).filter(Boolean))
      );
      const studentByChest = new Map<string, string>();
      if (chestNos.length > 0) {
        const { data: studs } = await supabase
          .from('students')
          .select('chest_no, name')
          .in('chest_no', chestNos);
        for (const s of studs || []) {
          if (s.chest_no) studentByChest.set(String(s.chest_no).trim(), String(s.name || ''));
        }
      }

      const latestResults = rows.slice(0, 8).map((r) => {
        const ev = eventMap.get(Number(r.item_id));
        const chest = String(r.chest_no || '').trim();
        return {
          id: String(r.id),
          eventName: ev?.name || `Event #${r.item_id}`,
          category: ev?.category || '',
          winnerName: studentByChest.get(chest) || (chest ? `Chest #${chest}` : 'Team Entry'),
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

    const { data: matchedStudents } = await supabase
      .from('students')
      .select('id, name, cic_no, chest_no, college_affl_no, phase')
      .or(`name.ilike.%${q}%,cic_no.ilike.%${q}%,chest_no.ilike.%${q}%`)
      .limit(6);

    const studentsList = matchedStudents || [];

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
    const nameByChest = new Map<string, string>();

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
        const { data: st } = await supabase
          .from('students')
          .select('chest_no, name')
          .in('chest_no', Array.from(allEventChests));
        for (const s of st || []) {
          if (s.chest_no) nameByChest.set(String(s.chest_no).trim(), String(s.name || ''));
        }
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

    // Batched fetch for matched participants (2 queries total instead of 2 per student)
    const studentIds = studentsList.map((st) => st.id);
    const studentChests = Array.from(
      new Set(studentsList.map((st) => String(st.chest_no || '').trim()).filter(Boolean))
    );

    const regsByStudent = new Map<string, number[]>();
    const resultsByChest = new Map<
      string,
      Map<number, { rank: number | null; grade: string; points: number }>
    >();

    if (studentIds.length > 0) {
      const [batchedRegs, batchedStuRes] = await Promise.all([
        supabase
          .from('registrations')
          .select('student_id, item_id')
          .in('student_id', studentIds),
        studentChests.length > 0
          ? supabase
              .from('results')
              .select('chest_no, item_id, rank, grade, points')
              .in('chest_no', studentChests)
              .eq('published', true)
          : Promise.resolve({ data: [] }),
      ]);

      for (const r of batchedRegs.data || []) {
        const sid = String(r.student_id);
        const arr = regsByStudent.get(sid) || [];
        if (r.item_id) arr.push(Number(r.item_id));
        regsByStudent.set(sid, arr);
      }

      for (const r of batchedStuRes.data || []) {
        const chest = String(r.chest_no || '').trim();
        if (!chest) continue;
        const map = resultsByChest.get(chest) || new Map();
        map.set(Number(r.item_id), {
          rank: r.rank ? Number(r.rank) : null,
          grade: String(r.grade || ''),
          points: Number(r.points || 0),
        });
        resultsByChest.set(chest, map);
      }
    }

    const participantResults = studentsList.map((st) => {
      const chest = String(st.chest_no || '').trim();
      const resByItem = resultsByChest.get(chest) || new Map();
      const uniqueItemIds = Array.from(
        new Set((regsByStudent.get(String(st.id)) || []).filter(Boolean))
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
