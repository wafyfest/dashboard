import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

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

export async function GET() {
  const db = getMainSupabase();
  if (!db) {
    return NextResponse.json(
      { error: 'Main Supabase is not configured.' },
      { status: 503 }
    );
  }

  const [stagesRes, schedulesRes, itemsRes, handoversRes] = await Promise.all([
    db.from('stages').select('stage_number, name').order('stage_number', { ascending: true }),
    db.from('schedules').select('item_id, stage_number, starting').order('starting', { ascending: true }),
    db.from('events').select('item_id, item_code, name_eng, name_mal, phase'),
    db
      .from('result_handovers')
      .select('id, stage_number, stage_name, item_id, event_name, event_code, status, requested_at, picked_up_at')
      .order('stage_number', { ascending: true })
      .order('requested_at', { ascending: false }),
  ]);

  const stageNames: Record<number, string> = {
    1: 'Stage 1',
    2: 'Stage 2',
    3: 'Stage 3',
    4: 'Stage 4',
    5: 'Stage 5',
    6: 'Stage 6',
  };
  for (const st of stagesRes.data || []) {
    const num = Number(st.stage_number);
    if (num >= 1 && num <= 6 && st.name) {
      stageNames[num] = `Stage ${num} (${String(st.name).trim()})`;
    }
  }

  const itemMap = new Map<
    number,
    { name: string; code: string; category: string }
  >();
  for (const it of itemsRes.data || []) {
    itemMap.set(Number(it.item_id), {
      name: String(it.name_eng || it.name_mal || it.item_code || `Programme ${it.item_id}`),
      code: String(it.item_code || ''),
      category: String(it.phase || ''),
    });
  }

  // Group programmes by stage_number (1..6)
  const programmesByStage: Record<
    number,
    Array<{
      item_id: number;
      event_name: string;
      event_code: string;
      category: string;
      starting: string;
    }>
  > = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };

  const seenPerStage = new Set<string>();
  for (const sch of schedulesRes.data || []) {
    const stNum = Number(sch.stage_number);
    const itemId = Number(sch.item_id);
    if (stNum < 1 || stNum > 6 || !itemId) continue;
    const dedupeKey = `${stNum}:${itemId}`;
    if (seenPerStage.has(dedupeKey)) continue;
    seenPerStage.add(dedupeKey);

    const meta = itemMap.get(itemId);
    programmesByStage[stNum].push({
      item_id: itemId,
      event_name: meta?.name || `Programme #${itemId}`,
      event_code: meta?.code || '',
      category: meta?.category || '',
      starting: String(sch.starting || ''),
    });
  }

  return NextResponse.json({
    stageNames,
    programmesByStage,
    handovers: handoversRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const db = getMainSupabase();
  if (!db) {
    return NextResponse.json(
      { error: 'Main Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const stageNumber = Number(body?.stage_number || 0);
    const stageName = String(body?.stage_name || `Stage ${stageNumber}`).trim();
    const itemId = Number(body?.item_id || 0);
    const eventName = String(body?.event_name || '').trim();
    const eventCode = String(body?.event_code || '').trim();

    if (stageNumber < 1 || stageNumber > 6 || !itemId || !eventName) {
      return NextResponse.json(
        { error: 'Valid stage_number (1-6), item_id, and event_name are required.' },
        { status: 400 }
      );
    }

    const { data, error } = await db
      .from('result_handovers')
      .upsert(
        {
          stage_number: stageNumber,
          stage_name: stageName,
          item_id: itemId,
          event_name: eventName,
          event_code: eventCode,
          status: 'REQUESTED',
          requested_at: new Date().toISOString(),
          picked_up_at: null,
        },
        { onConflict: 'stage_number,item_id' }
      )
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, handover: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to request handover';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const db = getMainSupabase();
  if (!db) {
    return NextResponse.json(
      { error: 'Main Supabase is not configured.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'id is required.' }, { status: 400 });
    }

    const { data, error } = await db
      .from('result_handovers')
      .update({
        status: 'PICKED_UP',
        picked_up_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, handover: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to mark picked up';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
