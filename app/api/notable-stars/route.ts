import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { requireServerRole } from '@/lib/serverAuth';
import { getSupervisorDb, isSupervisorDbConfigured, mirrorToSupervisorDb } from '@/lib/supervisorDb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SafeStarStudent {
  id: string;
  name: string;
  cic_no: string | number | null;
  phase: string;
  chest_no: string;
}

interface NotableStarEntry {
  student: SafeStarStudent;
  points: number;
  golds: number;
  silvers: number;
  bronzes: number;
}

export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get('scope');
  const includeTitles = req.nextUrl.searchParams.get('includeTitles') === '1';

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
        .select('id, category, chest_no, student_name, college_affl_no, college_name')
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

    const [resultsRes, studentsRes] = await Promise.all([
      adminClient
        .from('results')
        .select('chest_no, rank, points, published')
        .eq('college_affl_no', afflNo)
        .eq('published', true),
      adminClient
        .from('students')
        .select('id, name, cic_no, phase')
        .eq('college_affl_no', afflNo),
    ]);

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
      const rawIdentifier = String(res.chest_no ?? '').trim();
      if (!rawIdentifier) continue;

      const upper = rawIdentifier.toUpperCase();
      const digits = rawIdentifier.replace(/\D/g, '');
      const matched =
        studentByKey.get(upper) || (digits ? studentByKey.get(digits) : undefined);

      if (!matched) continue;

      const entry = tally.get(matched.id) ?? {
        student: matched,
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
      .slice(0, 4);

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
