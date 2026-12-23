import { SupabaseClient } from '@supabase/supabase-js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves chest numbers (including ST-/CH- prefixed, numeric CICs, or student UUIDs)
 * to student display names from `chest_no` and `students` tables.
 */
export async function resolveStudentNamesByChest(
  supabase: SupabaseClient,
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
