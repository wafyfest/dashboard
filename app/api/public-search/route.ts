import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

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

export async function GET(req: NextRequest) {
  try {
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

    // Load lightweight lookup tables in parallel
    const [collegesRes, eventsRes] = await Promise.all([
      supabase.from('colleges').select('affl_no, name, short_name'),
      supabase.from('events').select('item_id, name, name_eng, category, phase, mode'),
    ]);

    const collegeMap = new Map<number, string>();
    for (const c of collegesRes.data || []) {
      collegeMap.set(Number(c.affl_no), String(c.name || c.short_name || `AFF-${c.affl_no}`));
    }

    const eventMap = new Map<
      number,
      { item_id: number; name: string; category: string; phase: string; mode: string }
    >();
    for (const ev of eventsRes.data || []) {
      eventMap.set(Number(ev.item_id), {
        item_id: Number(ev.item_id),
        name: String(ev.name_eng || ev.name || `Event #${ev.item_id}`),
        category: String(ev.category || ''),
        phase: String(ev.phase || ''),
        mode: String(ev.mode || ''),
      });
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

    // Fetch details for matched events
    const eventResults = await Promise.all(
      matchedEvents.map(async (ev) => {
        const [regsRes, resRes] = await Promise.all([
          supabase
            .from('registrations')
            .select('id', { count: 'exact', head: true })
            .eq('item_id', ev.item_id),
          supabase
            .from('results')
            .select('id, college_affl_no, chest_no, rank, grade, points')
            .eq('item_id', ev.item_id)
            .eq('published', true)
            .order('rank', { ascending: true }),
        ]);

        const publishedRows = resRes.data || [];
        const chestList = Array.from(
          new Set(publishedRows.map((r) => String(r.chest_no || '').trim()).filter(Boolean))
        );
        const nameByChest = new Map<string, string>();
        if (chestList.length > 0) {
          const { data: st } = await supabase
            .from('students')
            .select('chest_no, name')
            .in('chest_no', chestList);
          for (const s of st || []) {
            if (s.chest_no) nameByChest.set(String(s.chest_no).trim(), String(s.name || ''));
          }
        }

        return {
          ...ev,
          registeredCount: regsRes.count ?? 0,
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
      })
    );

    // Fetch all registered events & results for matched participants
    const participantResults = await Promise.all(
      studentsList.map(async (st) => {
        const chest = String(st.chest_no || '').trim();
        const [regsRes, resRes] = await Promise.all([
          supabase
            .from('registrations')
            .select('item_id')
            .eq('student_id', st.id),
          chest
            ? supabase
                .from('results')
                .select('item_id, rank, grade, points')
                .eq('chest_no', chest)
                .eq('published', true)
            : Promise.resolve({ data: [] }),
        ]);

        const resByItem = new Map<number, { rank: number | null; grade: string; points: number }>();
        for (const r of resRes.data || []) {
          resByItem.set(Number(r.item_id), {
            rank: r.rank ? Number(r.rank) : null,
            grade: String(r.grade || ''),
            points: Number(r.points || 0),
          });
        }

        const uniqueItemIds = Array.from(
          new Set((regsRes.data || []).map((r) => Number(r.item_id)).filter(Boolean))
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
      })
    );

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
