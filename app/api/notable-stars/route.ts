import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { requireServerRole } from '@/lib/serverAuth';
import { getSupervisorDb, isSupervisorDbConfigured, mirrorToSupervisorDb } from '@/lib/supervisorDb';
import { filterNumericChestNos } from '@/lib/server/resolveStudentNames';
import { fetchAllPublishedResults } from '@/lib/server/supabasePagination';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SafeStarStudent {
  id: string;
  name: string;
  cic_no: string | number | null;
  phase: string;
  chest_no: string;
  college_affl_no: number | null;
  photo_url?: string | null;
}

interface NotableStarEntry {
  student: SafeStarStudent;
  collegeName?: string;
  collegeShort?: string;
  points: number;
  golds: number;
  silvers: number;
  bronzes: number;
}

export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get('scope');
  const includeTitles = req.nextUrl.searchParams.get('includeTitles') === '1';

  // Full-database student search for Manual Notable Star assignment (Admin / Result Entry only)
  if (scope === 'search_students') {
    const auth = await requireServerRole(['admin', 'result_entry']);
    if (!auth.ok) return auth.response;

    const rawQ = (req.nextUrl.searchParams.get('q') || '').trim();
    if (rawQ.length < 2) {
      return NextResponse.json({ students: [] }, { status: 200 });
    }

    try {
      const stripped = rawQ.replace(/^(ST-|CH-)/i, '').trim();
      const isNumeric = /^\d+$/.test(stripped);
      const matchedMap = new Map<string, any>();

      if (isNumeric) {
        const num = Number(stripped);
        const [chestRes, cicRes] = await Promise.all([
          auth.db.from('chest_no').select('chest_no, cic_no').eq('chest_no', num).limit(20),
          auth.db.from('students').select('id, name, cic_no, college_affl_no, class, phase').eq('cic_no', num).limit(20),
        ]);

        const extraCics = (chestRes.data || [])
          .map((r: any) => Number(r.cic_no))
          .filter((n: number) => Number.isFinite(n) && n > 0);

        if (extraCics.length > 0) {
          const { data: byChestStudents } = await auth.db
            .from('students')
            .select('id, name, cic_no, college_affl_no, class, phase')
            .in('cic_no', extraCics);
          for (const s of byChestStudents || []) {
            matchedMap.set(String(s.id || s.cic_no), s);
          }
        }
        for (const s of cicRes.data || []) {
          matchedMap.set(String(s.id || s.cic_no), s);
        }
      }

      const { data: byName } = await auth.db
        .from('students')
        .select('id, name, cic_no, college_affl_no, class, phase')
        .ilike('name', `%${rawQ}%`)
        .order('name', { ascending: true })
        .limit(30);

      for (const s of byName || []) {
        matchedMap.set(String(s.id || s.cic_no), s);
      }

      const studentsList = Array.from(matchedMap.values()).slice(0, 30);
      const cics = Array.from(
        new Set(
          studentsList
            .map((s: any) => Number(s.cic_no))
            .filter((n: number) => Number.isFinite(n) && n > 0)
        )
      );

      const chestByCic = new Map<string, string>();
      if (cics.length > 0) {
        const { data: chestRows } = await auth.db
          .from('chest_no')
          .select('chest_no, cic_no')
          .in('cic_no', cics);
        for (const ch of chestRows || []) {
          if (ch.cic_no != null && ch.chest_no != null) {
            chestByCic.set(String(ch.cic_no), String(ch.chest_no));
          }
        }
      }

      const enriched = studentsList.map((s: any) => ({
        id: String(s.id),
        name: String(s.name || ''),
        cic_no: s.cic_no != null ? String(s.cic_no) : null,
        chest_no: s.cic_no != null ? chestByCic.get(String(s.cic_no)) || null : null,
        college_affl_no: s.college_affl_no != null ? Number(s.college_affl_no) : null,
        class: s.class || null,
        phase: s.phase || null,
      }));

      return NextResponse.json({ students: enriched }, { status: 200 });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || 'Search failed', students: [] }, { status: 500 });
    }
  }

  // Festival-wide Notable Stars (Public: published-only without titles; Result Entry/Admin: full with titles)
  if (scope === 'festival') {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey || serviceRoleKey === 'your-service-role-key') {
      return NextResponse.json({ notableStars: [] }, { status: 200 });
    }

    try {
      if (includeTitles) {
        const auth = await requireServerRole(['admin', 'result_entry']);
        if (!auth.ok) return auth.response;

        const { data, error } = await auth.db
          .from('notable_stars')
          .select('*')
          .order('updated_at', { ascending: false });

        if (error) {
          return NextResponse.json({ error: error.message, notableStars: [] }, { status: 500 });
        }
        return NextResponse.json({ notableStars: data || [] }, { status: 200 });
      }

      const supDb = isSupervisorDbConfigured() ? getSupervisorDb() : null;
      const adminClient =
        supDb ||
        createClient(supabaseUrl, serviceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });

      const { data, error } = await adminClient
        .from('notable_stars')
        .select('id, award_key, title, category, chest_no, student_name, college_affl_no, college_name, points')
        .eq('published', true)
        .not('student_name', 'is', null);

      if (error) {
        return NextResponse.json({ notableStars: [] }, { status: 200 });
      }

      return NextResponse.json(
        { notableStars: data || [] },
        {
          status: 200,
          headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120' },
        }
      );
    } catch {
      return NextResponse.json({ notableStars: [] }, { status: 200 });
    }
  }

  if (scope === 'top5') {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    const supabaseKey =
      serviceRoleKey && serviceRoleKey !== 'your-service-role-key' ? serviceRoleKey : publicKey;

    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ stars: [] }, { status: 200 });
    }

    try {
      const mainClient = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const [resultsRes, eventsRes, collegesRes] = await Promise.all([
        fetchAllPublishedResults(
          mainClient,
          'item_id, chest_no, college_affl_no, rank, grade, points, published'
        ),
        mainClient
          .from('events')
          .select('item_id, name_eng, point_type, category, tabulation'),
        mainClient
          .from('colleges')
          .select('affl_no, name, short_name'),
      ]);

      const eventsById = new Map<number, any>(
        (eventsRes.data || []).map((ev: any) => [Number(ev.item_id), ev])
      );
      const collegesByAffl = new Map<number, { name: string; short_name: string }>(
        (collegesRes.data || []).map((c: any) => [
          Number(c.affl_no),
          { name: String(c.name || ''), short_name: String(c.short_name || '') },
        ])
      );

      // 1. Tally points per (chest_no, college_affl_no) for individual published events first
      const rawTally = new Map<
        string,
        {
          chestNo: string;
          afflNo: number | null;
          points: number;
          golds: number;
          silvers: number;
          bronzes: number;
          wins: Array<{
            itemName: string;
            rank: number;
            points: number;
            grade?: string;
            prize: string;
          }>;
        }
      >();

      for (const res of resultsRes.data || []) {
        const ev = res.item_id != null ? eventsById.get(Number(res.item_id)) : undefined;
        if (!ev) continue;
        const isGroup = ev.point_type === 'group' || ev.item_type === 'Group';
        const isNonTab = ev.tabulation === false || String(ev.category || '').trim().toUpperCase() === 'D';
        if (isGroup || isNonTab) continue;

        const rankNum = res.rank != null ? Number(res.rank) : 0;
        const gradeStr = String(res.grade || '').trim();
        const hasPlaceOrGrade =
          rankNum > 0 ||
          (gradeStr !== '' && gradeStr.toLowerCase() !== 'none' && gradeStr.toLowerCase() !== 'null');
        if (!hasPlaceOrGrade) continue;

        const rawChest = String(res.chest_no || '').trim();
        if (!rawChest) continue;

        const resAffl = res.college_affl_no != null ? Number(res.college_affl_no) : null;
        const key = `${resAffl ?? 'na'}:${rawChest.toUpperCase()}`;

        let entry = rawTally.get(key);
        if (!entry) {
          entry = {
            chestNo: rawChest,
            afflNo: resAffl,
            points: 0,
            golds: 0,
            silvers: 0,
            bronzes: 0,
            wins: [],
          };
          rawTally.set(key, entry);
        }

        const pts = Number(res.points) || 0;
        entry.points += pts;
        if (rankNum === 1) entry.golds += 1;
        else if (rankNum === 2) entry.silvers += 1;
        else if (rankNum === 3) entry.bronzes += 1;

        entry.wins.push({
          itemName: String(ev.name_eng || 'Competition Event'),
          rank: rankNum,
          points: pts,
          grade: gradeStr && gradeStr !== 'None' ? gradeStr : undefined,
          prize:
            rankNum === 1
              ? '1st Prize'
              : rankNum === 2
                ? '2nd Prize'
                : rankNum === 3
                  ? '3rd Prize'
                  : 'Merit',
        });
      }

      const topRaw = Array.from(rawTally.values())
        .filter((e) => e.points > 0)
        .sort((a, b) =>
          b.points - a.points ||
          b.golds - a.golds ||
          b.silvers - a.silvers ||
          b.bronzes - a.bronzes ||
          a.chestNo.localeCompare(b.chestNo)
        )
        .slice(0, 15);

      if (topRaw.length === 0) {
        return NextResponse.json({ stars: [] }, { status: 200 });
      }

      // 2. Resolve chest_no -> cic_no -> student (using Main DB, matching public-search pattern)
      const chestCandidates = filterNumericChestNos(topRaw.map((e) => e.chestNo));
      const { data: chestRows } =
        chestCandidates.length > 0
          ? await mainClient
              .from('chest_no')
              .select('cic_no, chest_no')
              .in('chest_no', chestCandidates)
          : { data: [] };

      const cicByChest = new Map<string, string>();
      const candidateCics = new Set<number>();
      for (const row of chestRows || []) {
        const ch = String(row.chest_no ?? '').trim();
        const cicNum = Number(row.cic_no);
        if (ch && Number.isFinite(cicNum) && cicNum > 0) {
          cicByChest.set(ch.toUpperCase(), String(cicNum));
          candidateCics.add(cicNum);
        }
      }

      const uuidChests: string[] = [];
      for (const e of topRaw) {
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(e.chestNo)) {
          uuidChests.push(e.chestNo);
          continue;
        }
        const stripped = e.chestNo.replace(/^(ST-|CH-)/i, '');
        if (/^\d+$/.test(stripped)) {
          const n = Number(stripped);
          if (Number.isFinite(n) && n > 0) candidateCics.add(n);
        }
      }

      const [byCicRes, byIdRes] = await Promise.all([
        candidateCics.size > 0
          ? mainClient
              .from('students')
              .select('id, name, cic_no, phase, college_affl_no')
              .in('cic_no', Array.from(candidateCics))
          : Promise.resolve({ data: [] }),
        uuidChests.length > 0
          ? mainClient
              .from('students')
              .select('id, name, cic_no, phase, college_affl_no')
              .in('id', uuidChests)
          : Promise.resolve({ data: [] }),
      ]);

      const studentRows = [...(byCicRes.data || []), ...(byIdRes.data || [])];
      const studentById = new Map<string, any>();
      const studentByCic = new Map<string, any>();
      const studentByAfflAndCic = new Map<string, any>();
      for (const s of studentRows) {
        if (s.id) studentById.set(String(s.id).toUpperCase(), s);
        const cic = s.cic_no != null ? String(s.cic_no).trim() : '';
        if (!cic) continue;
        studentByCic.set(cic.toUpperCase(), s);
        if (s.college_affl_no != null) {
          studentByAfflAndCic.set(`${Number(s.college_affl_no)}:${cic.toUpperCase()}`, s);
        }
      }

      const stars = topRaw.slice(0, 5).map((e) => {
        const mappedCic = cicByChest.get(e.chestNo.toUpperCase()) || e.chestNo.replace(/^(ST-|CH-)/i, '');
        const stu =
          studentById.get(e.chestNo.toUpperCase()) ||
          (e.afflNo != null ? studentByAfflAndCic.get(`${e.afflNo}:${mappedCic.toUpperCase()}`) : undefined) ||
          studentByCic.get(mappedCic.toUpperCase());

        const stuAffl = stu?.college_affl_no != null ? Number(stu.college_affl_no) : e.afflNo;
        const col = stuAffl != null ? collegesByAffl.get(stuAffl) : undefined;
        const resolvedCic = stu?.cic_no ?? (cicByChest.get(e.chestNo.toUpperCase()) || null);

        return {
          student: {
            id: stu ? String(stu.id) : `chest-${e.chestNo}`,
            name: stu?.name ? String(stu.name) : `Chest #${e.chestNo}`,
            cic_no: resolvedCic,
            phase: stu?.phase ? String(stu.phase) : '',
            chest_no: e.chestNo,
            college_affl_no: stuAffl,
          },
          collegeName: col?.name || col?.short_name || (stuAffl ? `College #${stuAffl}` : 'Wafy College'),
          collegeShort: col?.short_name || (stuAffl ? `#${stuAffl}` : ''),
          points: e.points,
          golds: e.golds,
          silvers: e.silvers,
          bronzes: e.bronzes,
          topWins: e.wins.sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 3),
        };
      });

      return NextResponse.json(
        { stars },
        {
          status: 200,
          headers: { 'Cache-Control': 'public, s-maxage=45, stale-while-revalidate=180' },
        }
      );
    } catch (err) {
      console.error('[API /api/notable-stars?scope=top5] Error:', err);
      return NextResponse.json({ stars: [] }, { status: 200 });
    }
  }

  const rawAffl = req.nextUrl.searchParams.get('college_affl_no');
  const afflNo = rawAffl ? Number(rawAffl) : NaN;

  if (!Number.isInteger(afflNo) || afflNo <= 0) {
    return NextResponse.json({ stars: [] }, { status: 200 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey || serviceRoleKey === 'your-service-role-key') {
    return NextResponse.json({ stars: [] }, { status: 200 });
  }

  try {
    const supDb = isSupervisorDbConfigured() ? getSupervisorDb() : null;
    const adminClient =
      supDb ||
      createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

    const [resultsRes, studentsRes, eventsRes, collegeRes] = await Promise.all([
      adminClient
        .from('results')
        .select('item_id, chest_no, rank, points, published')
        .eq('college_affl_no', afflNo)
        .eq('published', true),
      adminClient
        .from('students')
        .select('id, name, cic_no, phase, college_affl_no')
        .eq('college_affl_no', afflNo),
      adminClient
        .from('events')
        .select('item_id, point_type, category, tabulation'),
      adminClient
        .from('colleges')
        .select('affl_no, name, short_name')
        .eq('affl_no', afflNo)
        .maybeSingle(),
    ]);

    const excludedItemIds = new Set<number>(
      (eventsRes.data || [])
        .filter((ev: any) => {
          const isGroup = ev.point_type === 'group' || ev.item_type === 'Group';
          const isNonTab = ev.tabulation === false || String(ev.category || '').trim().toUpperCase() === 'D';
          return isGroup || isNonTab;
        })
        .map((ev: any) => Number(ev.item_id))
    );
    const collegeName = collegeRes.data?.name || '';
    const collegeShort = collegeRes.data?.short_name || '';

    const { data: resultsData, error: resErr } = resultsRes;
    if (resErr || !resultsData || resultsData.length === 0) {
      return NextResponse.json(
        { stars: [] },
        { status: 200, headers: { 'Cache-Control': 'public, s-maxage=45, stale-while-revalidate=180' } }
      );
    }

    const { data: studentsData, error: stuErr } = studentsRes;
    if (stuErr || !studentsData || studentsData.length === 0) {
      return NextResponse.json(
        { stars: [] },
        { status: 200, headers: { 'Cache-Control': 'public, s-maxage=45, stale-while-revalidate=180' } }
      );
    }

    const cicList = studentsData
      .map((s) => s.cic_no)
      .filter((c): c is number | string => c !== null && c !== undefined && String(c).trim() !== '');

    const chestByCic = new Map<string, string>();
    if (cicList.length > 0) {
      const { data: chestRows } = await adminClient
        .from('chest_no')
        .select('cic_no, chest_no')
        .in('cic_no', cicList);

      if (chestRows) {
        for (const row of chestRows) {
          if (row.cic_no != null && row.chest_no != null) {
            chestByCic.set(String(row.cic_no).trim(), String(row.chest_no).trim());
          }
        }
      }
    }

    // Build fast lookup maps for chest_no and cic_no -> student
    const studentByKey = new Map<string, SafeStarStudent>();
    for (const s of studentsData) {
      const cicStr = s.cic_no != null ? String(s.cic_no).trim() : '';
      const mappedChest = (cicStr && chestByCic.get(cicStr)) || '';
      const safeStu: SafeStarStudent = {
        id: String(s.id),
        name: String(s.name || 'Participant'),
        cic_no: s.cic_no ?? null,
        phase: String(s.phase || ''),
        chest_no: mappedChest,
        college_affl_no: s.college_affl_no != null ? Number(s.college_affl_no) : afflNo,
      };
      if (mappedChest) {
        studentByKey.set(mappedChest.toUpperCase(), safeStu);
      }
      if (cicStr) {
        studentByKey.set(cicStr.toUpperCase(), safeStu);
        studentByKey.set(`ST-${cicStr}`.toUpperCase(), safeStu);
      }
      studentByKey.set(safeStu.id.toUpperCase(), safeStu);
    }

    const tally = new Map<string, NotableStarEntry>();
    for (const res of resultsData) {
      if (res.item_id != null && excludedItemIds.has(Number(res.item_id))) continue;
      const rawIdentifier = String(res.chest_no ?? '').trim();
      if (!rawIdentifier) continue;

      const upper = rawIdentifier.toUpperCase();
      const digits = rawIdentifier.replace(/\D/g, '');
      const matched =
        studentByKey.get(upper) || (digits ? studentByKey.get(digits) : undefined);

      if (!matched) continue;

      const entry = tally.get(matched.id) ?? {
        student: matched,
        collegeName,
        collegeShort,
        points: 0,
        golds: 0,
        silvers: 0,
        bronzes: 0,
      };

      entry.points += Number(res.points) || 0;
      const rank = Number(res.rank);
      if (rank === 1) entry.golds += 1;
      else if (rank === 2) entry.silvers += 1;
      else if (rank === 3) entry.bronzes += 1;

      tally.set(matched.id, entry);
    }

    const stars = Array.from(tally.values())
      .filter((e) => e.points > 0)
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.golds !== a.golds) return b.golds - a.golds;
        if (b.silvers !== a.silvers) return b.silvers - a.silvers;
        return b.bronzes - a.bronzes;
      })
      .slice(0, 5);

    return NextResponse.json(
      { stars },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=45, stale-while-revalidate=180',
        },
      }
    );
  } catch (err) {
    console.error('[API /api/notable-stars] Error:', err);
    return NextResponse.json({ stars: [] }, { status: 200 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(['admin', 'result_entry']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const action = String(body?.action || 'save');

    if (action === 'save') {
      const awardKey = String(body?.award_key || '').trim();
      const title = String(body?.title || '').trim();
      const category = String(body?.category || 'Special').trim();
      const mode = body?.mode === 'manual' ? 'manual' : 'auto';
      if (!awardKey || !title) {
        return NextResponse.json({ error: 'award_key and title are required.' }, { status: 400 });
      }

      const payload = {
        award_key: awardKey,
        title,
        category,
        mode,
        chest_no: body?.chest_no ? String(body.chest_no).trim().toUpperCase() : null,
        cic_no: body?.cic_no ? String(body.cic_no).trim() : null,
        student_name: body?.student_name ? String(body.student_name).trim() : null,
        college_affl_no: body?.college_affl_no != null ? Number(body.college_affl_no) : null,
        college_name: body?.college_name ? String(body.college_name).trim() : null,
        points: Number(body?.points) || 0,
        published: Boolean(body?.published),
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await auth.db
        .from('notable_stars')
        .upsert(payload, { onConflict: 'award_key' })
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (data) {
        await mirrorToSupervisorDb('notable_stars:save', async (supDb) => {
          await supDb.from('notable_stars').upsert(data, { onConflict: 'award_key' });
        });
      }
      revalidateTag('public-snapshot', { expire: 0 });
      return NextResponse.json({ success: true, record: data });
    }

    if (action === 'toggle_publish') {
      const awardKey = String(body?.award_key || '').trim();
      const published = Boolean(body?.published);
      if (!awardKey) {
        return NextResponse.json({ error: 'award_key is required.' }, { status: 400 });
      }

      const { data, error } = await auth.db
        .from('notable_stars')
        .update({ published, updated_at: new Date().toISOString() })
        .eq('award_key', awardKey)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (data) {
        await mirrorToSupervisorDb('notable_stars:toggle_publish', async (supDb) => {
          await supDb.from('notable_stars').upsert(data, { onConflict: 'award_key' });
        });
      }
      revalidateTag('public-snapshot', { expire: 0 });
      return NextResponse.json({ success: true, record: data });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save notable star.' }, { status: 500 });
  }
}
