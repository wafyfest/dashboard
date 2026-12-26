import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireServerRole } from '@/lib/serverAuth';
import { mirrorToSupervisorDb } from '@/lib/supervisorDb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['admin', 'convenor', 'result_entry', 'volunteer'];
const POINT_TABLE_ONLY_KEYS = new Set(['point_table_locked', 'point_table_hidden_sections']);
const VOLUNTEER_ONLY_KEYS = new Set(['volunteer_reg_locked']);

const ALLOWED_COLUMNS = new Set([
  'fest_name',
  'reg_deadline',
  'fine_deadline',
  'rulebook_url',
  'volunteer_reg_locked',
  'hall_ticket_download_enabled',
  'hall_ticket_mode',
  'schedule_locked',
  'replacement_fee',
  'replacement_locked',
  'replacement_locked_onstage',
  'replacement_locked_offstage',
  'replacement_locked_submission',
  'replacement_locked_screening',
  'replacement_locked_general',
  'replacement_locked_special',
  'fine_payment_blocked',
  'appeal_locked',
  'point_table_locked',
  'point_table_hidden_sections',
]);

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const settings = body?.settings;
    if (!settings || typeof settings !== 'object') {
      return NextResponse.json({ error: 'Invalid settings payload.' }, { status: 400 });
    }

    const payload = { ...settings } as Record<string, unknown>;
    if (typeof payload.reg_deadline === 'string' && payload.reg_deadline) {
      if (!payload.fine_deadline) {
        payload.fine_deadline = payload.reg_deadline;
      }
    }

    // Sanitize payload to only valid columns on fest_settings
    const cleanPayload: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(payload)) {
      if (ALLOWED_COLUMNS.has(key)) {
        if (key === 'hall_ticket_mode') {
          const mode = String(val ?? '').trim().toLowerCase();
          if (mode === 'offstage' || mode === 'onstage' || mode === 'both') {
            cleanPayload[key] = mode;
          }
        } else if (key === 'appeal_locked' || key === 'point_table_locked') {
          cleanPayload[key] = Boolean(val);
        } else if (key === 'point_table_hidden_sections') {
          cleanPayload[key] = Array.isArray(val) ? val.map(v => String(v)) : [];
        } else {
          cleanPayload[key] = val;
        }
      }
    }

    if (auth.role === 'result_entry') {
      const hasDisallowedKey = Object.keys(cleanPayload).some(k => !POINT_TABLE_ONLY_KEYS.has(k));
      if (hasDisallowedKey) {
        return NextResponse.json(
          { error: 'Result Entry can only update Point Table visibility settings.' },
          { status: 403 }
        );
      }
    }

    if (auth.role === 'volunteer') {
      const hasDisallowedKey = Object.keys(cleanPayload).some(k => !VOLUNTEER_ONLY_KEYS.has(k));
      if (hasDisallowedKey) {
        return NextResponse.json(
          { error: 'Volunteer Manager can only update volunteer registration lock settings.' },
          { status: 403 }
        );
      }
    }

    if (Object.keys(cleanPayload).length === 0) {
      return NextResponse.json({ success: true, message: 'No recognized settings to update.' });
    }

    // Try updating singleton row 1 first to avoid NOT-NULL insert violations on partial payloads
    const { data: updateData, error: updateError } = await auth.db
      .from('fest_settings')
      .update(cleanPayload)
      .eq('id', 1)
      .select();

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    // If row 1 did not exist yet, fallback to upsert
    if (!updateData || updateData.length === 0) {
      const { error: upsertError } = await auth.db
        .from('fest_settings')
        .upsert({ id: 1, ...cleanPayload });

      if (upsertError) {
        return NextResponse.json({ error: upsertError.message }, { status: 500 });
      }
    }

    const { data: fullRow } = await auth.db
      .from('fest_settings')
      .select('id,fest_name,reg_deadline,fine_deadline,rulebook_url,volunteer_reg_locked,hall_ticket_download_enabled,hall_ticket_mode,schedule_locked,replacement_fee,replacement_locked,fine_payment_blocked,appeal_locked,point_table_locked,point_table_hidden_sections')
      .eq('id', 1)
      .maybeSingle();

    if (fullRow) {
      await mirrorToSupervisorDb('fest_settings', async (supDb) => {
        await supDb.from('fest_settings').upsert(fullRow, { onConflict: 'id' });
      });
    }

    revalidateTag('public-snapshot', { expire: 0 });
    revalidateTag('public-metadata', { expire: 0 });
    revalidatePath('/');
    revalidatePath('/results');
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
