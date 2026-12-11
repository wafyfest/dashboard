import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import { createClient as createServerSupabase } from '@/lib/server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { isSupervisorAllowedEvent } from '@/lib/types/fest';
import { SUPERVISOR_TOKEN_COOKIE, verifySupervisorToken } from '@/lib/supervisorSession';
import { getSupervisorDb, isSupervisorDbConfigured } from '@/lib/supervisorDb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function syncTopicToSupervisorDb(action: 'upsert' | 'delete', rowOrId: any) {
  if (!isSupervisorDbConfigured()) return;
  const supDb = getSupervisorDb();
  if (!supDb) return;
  try {
    if (action === 'delete') {
      await supDb.from('topics').delete().eq('id', rowOrId);
    } else if (rowOrId) {
      const { college_affl_no: _omitCollege, ...supRow } = rowOrId;
      await supDb.from('topics').upsert(supRow, { onConflict: 'id' });
    }
  } catch (err) {
    console.warn('[topics] Failed to mirror topic change to Supervisor DB:', err);
  }
}

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

// Cached check whether 'topic' text column exists on the topics table
let _hasTopicColumn: boolean | null = null;
async function checkHasTopicColumn(db: any): Promise<boolean> {
  if (_hasTopicColumn !== null) return _hasTopicColumn;
  try {
    const { error } = await db.from('topics').select('topic').limit(1);
    _hasTopicColumn = !error || !error.message.includes('topic');
  } catch {
    _hasTopicColumn = false;
  }
  return _hasTopicColumn;
}

// Cached check whether 'closing_time' column exists on the topics table
let _hasClosingTimeColumn: boolean | null = null;
async function checkHasClosingTimeColumn(db: any): Promise<boolean> {
  if (_hasClosingTimeColumn !== null) return _hasClosingTimeColumn;
  try {
    const { error } = await db.from('topics').select('closing_time').limit(1);
    _hasClosingTimeColumn = !error || !error.message.includes('closing_time');
  } catch {
    _hasClosingTimeColumn = false;
  }
  return _hasClosingTimeColumn;
}

// Cached check whether 'hide_supervisor' column exists on the topics table
let _hasHideSupervisorColumn: boolean | null = null;
async function checkHasHideSupervisorColumn(db: any): Promise<boolean> {
  if (_hasHideSupervisorColumn !== null) return _hasHideSupervisorColumn;
  try {
    const { error } = await db.from('topics').select('hide_supervisor').limit(1);
    _hasHideSupervisorColumn = !error || !error.message.includes('hide_supervisor');
  } catch {
    _hasHideSupervisorColumn = false;
  }
  return _hasHideSupervisorColumn;
}

// Cached check whether 'college_affl_no' column exists on the topics table
let _hasCollegeAfflNoColumn: boolean | null = null;
async function checkHasCollegeAfflNoColumn(db: any): Promise<boolean> {
  if (_hasCollegeAfflNoColumn !== null) return _hasCollegeAfflNoColumn;
  try {
    const { error } = await db.from('topics').select('college_affl_no').limit(1);
    _hasCollegeAfflNoColumn = !error || !error.message.includes('college_affl_no');
  } catch {
    _hasCollegeAfflNoColumn = false;
  }
  return _hasCollegeAfflNoColumn;
}

/**
 * GET /api/topics
 * - Admins receive all topic configurations (including future and hidden).
 * - Colleges and other roles receive ONLY topics where hide is false AND outing_time <= current time.
 */
export async function GET(req: NextRequest) {
  try {
    const adminDb = getAdminClient();
    if (!adminDb) {
      return NextResponse.json({ error: 'Supabase admin client unavailable' }, { status: 503 });
    }

    // Determine caller role:
    // - If ?audience=supervisor is explicitly requested (SupervisorView) and a valid supervisor cookie exists,
    //   use supervisor role even if the user also has an admin session in another tab.
    // - Otherwise, check Supabase admin/convenor session FIRST so a stale supervisor cookie in the same browser
    //   never causes the Admin Panel to receive supervisor-filtered topics.
    const audienceParam = req.nextUrl.searchParams.get('audience');
    let isAdmin = false;
    let callerRole: string | null = null;
    let callerCollegeAfflNo: number | null = null;
    const supSessionFromCookie = verifySupervisorToken(
      req.cookies.get(SUPERVISOR_TOKEN_COOKIE)?.value
    );

    if (audienceParam === 'supervisor' && supSessionFromCookie) {
      callerRole = 'supervisor';
    } else {
      const hasAuthCookie = req.cookies.getAll().some(c => c.name.startsWith('sb-'));
      if (hasAuthCookie) {
        try {
          const sessionClient = await createServerSupabase();
          const { data: { user } } = await sessionClient.auth.getUser();
          if (user) {
            const { data: profile } = await sessionClient
              .from('profiles')
              .select('role, college_affl_no')
              .eq('id', user.id)
              .maybeSingle();
            callerRole = profile?.role ? String(profile.role) : null;
            if (profile?.college_affl_no !== undefined && profile?.college_affl_no !== null) {
              callerCollegeAfflNo = Number(profile.college_affl_no);
            } else if (callerRole === 'college' && user.email) {
              const { data: matchedCollege } = await adminDb
                .from('colleges')
                .select('affl_no')
                .eq('email', user.email.toLowerCase())
                .maybeSingle();
              if (matchedCollege?.affl_no !== undefined && matchedCollege?.affl_no !== null) {
                callerCollegeAfflNo = Number(matchedCollege.affl_no);
              }
            }
            if (callerRole === 'admin' || callerRole === 'convenor') {
              isAdmin = true;
            }
          }
        } catch {
          // If session retrieval fails, treat as view-only (non-admin)
          isAdmin = false;
        }
      }

      if (!isAdmin && audienceParam !== 'admin' && supSessionFromCookie) {
        callerRole = 'supervisor';
      }
    }

    // Route supervisor topic reads to the dedicated Supervisor DB
    const queryDb = callerRole === 'supervisor' ? (getSupervisorDb() ?? adminDb) : adminDb;

    // Fetch topics from database
    const nowIso = new Date().toISOString();
    const hasClosingCol = callerRole === 'supervisor' ? true : await checkHasClosingTimeColumn(queryDb);
    const hasHideSupCol = callerRole === 'supervisor' ? true : await checkHasHideSupervisorColumn(queryDb);
    const hasCollegeAfflCol = callerRole === 'supervisor' ? false : await checkHasCollegeAfflNoColumn(queryDb);
    let query = queryDb.from('topics').select('*');

    if (!isAdmin) {
      // Non-admin view-only filter:
      // - supervisor checks hide_supervisor independently of college hide
      // - college and other non-admins check hide and college_affl_no isolation
      // - outing_time must have arrived, and closing_time (if set) must be in the future.
      if (callerRole === 'supervisor') {
        if (hasHideSupCol) {
          query = query.eq('hide_supervisor', false);
        } else {
          query = query.eq('hide', false);
        }
      } else {
        query = query.eq('hide', false);
        if (hasCollegeAfflCol) {
          if (callerRole === 'college' && callerCollegeAfflNo !== null && !Number.isNaN(callerCollegeAfflNo)) {
            query = query.or(`college_affl_no.is.null,college_affl_no.eq.${callerCollegeAfflNo}`);
          } else {
            query = query.is('college_affl_no', null);
          }
        }
      }
      query = query.lte('outing_time', nowIso);
      if (hasClosingCol) {
        query = query.or(`closing_time.is.null,closing_time.gt.${nowIso}`);
      }
      query = query.order('outing_time', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    const { data: topicsData, error: topicsErr } = await query;
    if (topicsErr) {
      console.error('Error fetching topics:', topicsErr.message);
      return NextResponse.json({ error: topicsErr.message, topics: [] }, { status: 500 });
    }

    // Resolve event details for each topic
    const { data: eventsData } = await queryDb
      .from('events')
      .select('item_id, item_code, name_eng, name_mal, phase, category, mode, is_submission, is_screening');

    const eventMap = new Map<number, any>();
    if (eventsData) {
      eventsData.forEach(ev => eventMap.set(Number(ev.item_id), ev));
    }

    let resolvedTopics = (topicsData || []).map(t => ({
      ...t,
      item: eventMap.get(Number(t.item_id)) || null
    }));

    if (callerRole === 'supervisor') {
      const supSession = verifySupervisorToken(
        req.cookies.get(SUPERVISOR_TOKEN_COOKIE)?.value
      );
      if (!supSession) {
        return NextResponse.json({
          topics: [],
          isAdmin: false,
          requiresSupervisorCode: true,
          serverTime: nowIso,
        });
      }

      const [{ data: regsData }, { data: attData }] = await Promise.all([
        queryDb
          .from('registrations')
          .select('item_id')
          .eq('college_affl_no', supSession.college_affl_no),
        queryDb
          .from('supervisor_attendance')
          .select('item_id')
          .eq('college_affl_no', supSession.college_affl_no)
          .eq('is_present', true),
      ]);

      const registeredItemIds = new Set<number>(
        (regsData || []).map(r => Number(r.item_id))
      );
      const presentItemIds = new Set<number>(
        (attData || [])
          .map(a => Number(a.item_id))
          .filter(id => registeredItemIds.has(id))
      );

      resolvedTopics = resolvedTopics.filter(
        t =>
          t.item &&
          isSupervisorAllowedEvent(t.item) &&
          presentItemIds.has(Number(t.item_id))
      );
    }

    const isPublicResponse = !isAdmin && callerRole !== 'supervisor' && callerRole !== 'college';

    return NextResponse.json(
      {
        topics: resolvedTopics,
        isAdmin,
        serverTime: nowIso
      },
      {
        headers: {
          'Cache-Control': isPublicResponse
            ? 'public, s-maxage=30, stale-while-revalidate=120'
            : 'private, no-store',
        },
      }
    );
  } catch (err: any) {
    console.error('Unexpected error in GET /api/topics:', err);
    return NextResponse.json({ error: err.message || 'Internal server error', topics: [] }, { status: 500 });
  }
}

/**
 * POST /api/topics
 * - Creates a new topic (Admin only)
 */
export async function POST(req: NextRequest) {
  const auth = await requireServerRole(['admin', 'convenor']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const itemId = Number(body?.item_id);
    const outingTime = body?.outing_time;
    const closingTime = body?.closing_time ? String(body.closing_time).trim() : null;
    const hide = Boolean(body?.hide);
    const hideSupervisor = Boolean(body?.hide_supervisor);
    const topicText = body?.topic !== undefined ? String(body?.topic).trim() : null;
    let collegeAfflNo: number | null = null;
    if (body?.college_affl_no !== undefined && body?.college_affl_no !== null && String(body.college_affl_no).trim() !== '') {
      const parsedAffl = Number(body.college_affl_no);
      if (!Number.isInteger(parsedAffl) || parsedAffl <= 0) {
        return NextResponse.json({ error: 'Invalid college affiliation number.' }, { status: 400 });
      }
      collegeAfflNo = parsedAffl;
    }

    if (!itemId || Number.isNaN(itemId)) {
      return NextResponse.json({ error: 'A valid subject (item_id) is required.' }, { status: 400 });
    }

    if (!outingTime) {
      return NextResponse.json({ error: 'Outing time is required.' }, { status: 400 });
    }

    const outingDate = new Date(outingTime);
    if (isNaN(outingDate.getTime())) {
      return NextResponse.json({ error: 'Invalid outing time.' }, { status: 400 });
    }

    let closingIso: string | null = null;
    if (closingTime) {
      const closingDate = new Date(closingTime);
      if (isNaN(closingDate.getTime())) {
        return NextResponse.json({ error: 'Invalid closing time.' }, { status: 400 });
      }
      if (closingDate.getTime() <= outingDate.getTime()) {
        return NextResponse.json({ error: 'Closing time must be after outing time.' }, { status: 400 });
      }
      closingIso = closingDate.toISOString();
    }

    // Build payload
    const payload: Record<string, any> = {
      item_id: itemId,
      outing_time: outingDate.toISOString(),
      hide: hide
    };

    const hasTopicCol = await checkHasTopicColumn(auth.db);
    if (hasTopicCol && topicText !== null) {
      payload.topic = topicText;
    }

    const hasClosingCol = await checkHasClosingTimeColumn(auth.db);
    if (hasClosingCol && closingIso !== null) {
      payload.closing_time = closingIso;
    }

    const hasHideSupCol = await checkHasHideSupervisorColumn(auth.db);
    if (hasHideSupCol) {
      payload.hide_supervisor = hideSupervisor;
    }

    const hasCollegeAfflCol = await checkHasCollegeAfflNoColumn(auth.db);
    if (hasCollegeAfflCol) {
      payload.college_affl_no = collegeAfflNo;
    }

    const { data, error } = await auth.db
      .from('topics')
      .insert(payload)
      .select()
      .single();

    if (error) {
      console.error('Error inserting topic:', error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await syncTopicToSupervisorDb('upsert', data);

    // Attach item details
    const { data: ev } = await auth.db
      .from('events')
      .select('item_id, item_code, name_eng, name_mal, phase, category, mode, is_submission, is_screening')
      .eq('item_id', itemId)
      .maybeSingle();

    return NextResponse.json({
      success: true,
      topic: {
        ...data,
        item: ev || null
      }
    });
  } catch (err: any) {
    console.error('Unexpected error in POST /api/topics:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

/**
 * PUT /api/topics
 * - Updates an existing topic (Admin only)
 */
export async function PUT(req: NextRequest) {
  const auth = await requireServerRole(['admin', 'convenor']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = Number(body?.id);

    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ error: 'Valid topic ID is required.' }, { status: 400 });
    }

    const payload: Record<string, any> = {};

    if (body.item_id !== undefined) {
      const itemId = Number(body.item_id);
      if (Number.isNaN(itemId)) {
        return NextResponse.json({ error: 'Invalid item_id.' }, { status: 400 });
      }
      payload.item_id = itemId;
    }

    if (body.outing_time !== undefined) {
      const outingDate = new Date(body.outing_time);
      if (isNaN(outingDate.getTime())) {
        return NextResponse.json({ error: 'Invalid outing time.' }, { status: 400 });
      }
      payload.outing_time = outingDate.toISOString();
    }

    const hasClosingCol = await checkHasClosingTimeColumn(auth.db);
    if (hasClosingCol && body.closing_time !== undefined) {
      if (body.closing_time === null || String(body.closing_time).trim() === '') {
        payload.closing_time = null;
      } else {
        const closingDate = new Date(body.closing_time);
        if (isNaN(closingDate.getTime())) {
          return NextResponse.json({ error: 'Invalid closing time.' }, { status: 400 });
        }
        if (payload.outing_time && closingDate.getTime() <= new Date(payload.outing_time).getTime()) {
          return NextResponse.json({ error: 'Closing time must be after outing time.' }, { status: 400 });
        }
        payload.closing_time = closingDate.toISOString();
      }
    }

    if (body.hide !== undefined) {
      payload.hide = Boolean(body.hide);
    }

    const hasHideSupCol = await checkHasHideSupervisorColumn(auth.db);
    if (hasHideSupCol && body.hide_supervisor !== undefined) {
      payload.hide_supervisor = Boolean(body.hide_supervisor);
    }

    const hasTopicCol = await checkHasTopicColumn(auth.db);
    if (hasTopicCol && body.topic !== undefined) {
      payload.topic = body.topic ? String(body.topic).trim() : null;
    }

    const hasCollegeAfflCol = await checkHasCollegeAfflNoColumn(auth.db);
    if (hasCollegeAfflCol && body.college_affl_no !== undefined) {
      if (body.college_affl_no === null || String(body.college_affl_no).trim() === '') {
        payload.college_affl_no = null;
      } else {
        const parsedAffl = Number(body.college_affl_no);
        if (!Number.isInteger(parsedAffl) || parsedAffl <= 0) {
          return NextResponse.json({ error: 'Invalid college affiliation number.' }, { status: 400 });
        }
        payload.college_affl_no = parsedAffl;
      }
    }

    const { data, error } = await auth.db
      .from('topics')
      .update(payload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Error updating topic:', error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await syncTopicToSupervisorDb('upsert', data);

    // Resolve event details
    let ev = null;
    if (data?.item_id) {
      const { data: itemData } = await auth.db
        .from('events')
        .select('item_id, item_code, name_eng, name_mal, phase, category, mode, is_submission, is_screening')
        .eq('item_id', data.item_id)
        .maybeSingle();
      ev = itemData;
    }

    return NextResponse.json({
      success: true,
      topic: {
        ...data,
        item: ev || null
      }
    });
  } catch (err: any) {
    console.error('Unexpected error in PUT /api/topics:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

/**
 * DELETE /api/topics?id=123
 * - Deletes a topic entry (Admin only)
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireServerRole(['admin', 'convenor']);
  if (!auth.ok) return auth.response;

  try {
    const rawId = req.nextUrl.searchParams.get('id');
    const id = rawId ? Number(rawId) : NaN;

    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ error: 'Valid topic ID is required.' }, { status: 400 });
    }

    const { error } = await auth.db
      .from('topics')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting topic:', error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await syncTopicToSupervisorDb('delete', id);

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    console.error('Unexpected error in DELETE /api/topics:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
