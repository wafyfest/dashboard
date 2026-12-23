import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireServerRole } from '@/lib/serverAuth';
import { mirrorToSupervisorDb } from '@/lib/supervisorDb';
import { isCampaignSettingEvent } from '@/lib/types/fest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['admin', 'result_entry', 'convenor'];

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const action = body?.action as string;
    const itemId = Number(body?.itemId);

    if (!itemId || Number.isNaN(itemId)) {
      return NextResponse.json({ error: 'Valid itemId is required.' }, { status: 400 });
    }

    if (action === 'submit') {
      // 1. Guard against overwriting published results unless caller is admin
      const { data: existingResults, error: checkErr } = await auth.db
        .from('results')
        .select('published')
        .eq('item_id', itemId);

      if (checkErr) {
        return NextResponse.json({ error: checkErr.message }, { status: 500 });
      }

      const isAlreadyPublished = existingResults?.some(r => r.published === true);
      if (isAlreadyPublished && auth.role !== 'admin') {
        return NextResponse.json(
          { error: 'Forbidden: Results for this event have been officially published and write-locked.' },
          { status: 403 }
        );
      }

      // 2. Fetch event metadata & authoritative code letter mapping
      const { data: itemMeta } = await auth.db
        .from('events')
        .select('item_id, item_code, name_eng')
        .eq('item_id', itemId)
        .maybeSingle();

      const isCampaign = isCampaignSettingEvent(itemMeta || { item_id: itemId });

      const { data: codeLetters } = await auth.db
        .from('code_letters')
        .select('code_letter, chest_no, college_affl_no, round')
        .eq('item_id', itemId);

      // Prefer higher round when the same blind letter is reused across rounds,
      // and key by chest+letter so an explicit chest_no never resolves to the wrong round's student.
      const sortedCodes = [...(codeLetters || [])].sort(
        (a, b) => Number(a.round || 1) - Number(b.round || 1)
      );
      const byLetter = new Map<string, (typeof sortedCodes)[number]>();
      const byChestAndLetter = new Map<string, (typeof sortedCodes)[number]>();
      for (const c of sortedCodes) {
        const l = String(c.code_letter || '').trim().toUpperCase();
        if (!l) continue;
        byLetter.set(l, c);
        const ch = String(c.chest_no || '').trim().toUpperCase();
        if (ch) byChestAndLetter.set(`${ch}::${l}`, c);
      }

      const payloads = Array.isArray(body?.results) ? body.results : [];
      const shouldPublish = body?.publish !== undefined ? Boolean(body.publish) : false;

      const cleanPayloads = payloads.map((r: Record<string, unknown>) => {
        const rawLetter = String(r.code_letter ?? '').trim().toUpperCase();
        const letter = rawLetter && rawLetter !== 'NULL' && rawLetter !== 'UNDEFINED' ? rawLetter : null;
        const rawChest = String(r.chest_no ?? '').trim().toUpperCase();
        const meta = letter
          ? ((rawChest ? byChestAndLetter.get(`${rawChest}::${letter}`) : null) || byLetter.get(letter))
          : null;
        const collegeAfflNo = meta?.college_affl_no != null
          ? Number(meta.college_affl_no)
          : (r.college_affl_no != null ? Number(r.college_affl_no) : null);
        const chestNo = meta?.chest_no
          ? String(meta.chest_no).trim()
          : (r.chest_no ? String(r.chest_no).trim() : null);

        // Sanitize rank: only 1, 2, 3 or null (never 0 or NaN)
        const rawRank = r.rank != null && r.rank !== '' && r.rank !== 'none' ? Number(r.rank) : null;
        const cleanRank = rawRank && [1, 2, 3].includes(rawRank) ? rawRank : null;
        const cleanMark = Math.min(100, Math.max(0, Number(r.mark_percentage) || 0));
        const cleanGrade = String(r.grade || 'None');
        const normGrade = cleanGrade.trim().toUpperCase();
        const computedPoints = isCampaign
          ? (normGrade === 'A' ? 30 : normGrade === 'B' ? 20 : normGrade === 'C' ? 10 : 0)
          : (Number(r.points) || 0);

        return {
          item_id: itemId,
          code_letter: letter,
          college_affl_no: collegeAfflNo,
          chest_no: chestNo,
          mark_percentage: cleanMark,
          grade: cleanGrade,
          rank: cleanRank,
          points: computedPoints,
          published: r.published !== undefined ? Boolean(r.published) : shouldPublish,
          best_in_fest: Boolean(r.best_in_fest),
        };
      });

      // Snapshot previous rows before replacing so failed inserts can roll back safely
      const { data: prevRows } = await auth.db
        .from('results')
        .select('item_id, code_letter, college_affl_no, chest_no, mark_percentage, grade, rank, points, published, best_in_fest')
        .eq('item_id', itemId);

      const { error: delErr } = await auth.db
        .from('results')
        .delete()
        .eq('item_id', itemId);

      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }

      if (cleanPayloads.length > 0) {
        const { error: insErr } = await auth.db.from('results').insert(cleanPayloads);
        if (insErr) {
          if (prevRows && prevRows.length > 0) {
            await auth.db.from('results').insert(prevRows);
          }
          return NextResponse.json({ error: insErr.message }, { status: 500 });
        }
      }

      const { data: syncedRows } = await auth.db
        .from('results')
        .select('id, item_id, code_letter, college_affl_no, chest_no, mark_percentage, grade, rank, points, published, best_in_fest, created_at')
        .eq('item_id', itemId);

      await mirrorToSupervisorDb('results:submit', async (supDb) => {
        await supDb.from('results').delete().eq('item_id', itemId);
        if (syncedRows && syncedRows.length > 0) {
          await supDb.from('results').insert(syncedRows);
        }
      });

      revalidateTag('public-snapshot', { expire: 0 });
      revalidatePath('/');
      revalidatePath('/results');
      return NextResponse.json({ success: true });
    }

    if (action === 'publish') {
      if (auth.role !== 'admin' && auth.role !== 'result_entry' && auth.role !== 'convenor') {
        return NextResponse.json(
          { error: 'Forbidden: only tabulation officers (admin / result_entry) can publish official results.' },
          { status: 403 }
        );
      }

      const publish = Boolean(body?.publish);
      const { error } = await auth.db
        .from('results')
        .update({ published: publish })
        .eq('item_id', itemId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await mirrorToSupervisorDb('results:publish', async (supDb) => {
        await supDb.from('results').update({ published: publish }).eq('item_id', itemId);
      });

      revalidateTag('public-snapshot', { expire: 0 });
      revalidatePath('/');
      revalidatePath('/results');
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
