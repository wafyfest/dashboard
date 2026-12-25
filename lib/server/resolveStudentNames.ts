import { SupabaseClient } from '@supabase/supabase-js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_RE = /^\d+$/;
const CHUNK_SIZE = 200;

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/**
 * Filters raw chest number strings down to valid positive safe integers for `chest_no.chest_no` (BIGINT).
 */
export function filterNumericChestNos(rawChestNos: string[]): number[] {
  return Array.from(
    new Set(
      rawChestNos
        .map((ch) => ch.trim())
        .filter((ch) => NUMERIC_RE.test(ch))
        .map((ch) => Number(ch))
        .filter((n) => Number.isSafeInteger(n) && n > 0)
    )
  );
}

/**
 * Resolves chest numbers (numeric chest_no, ST-/CH- prefixed, numeric CICs, or student UUIDs)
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

  // chest_no.chest_no is BIGINT in Postgres: only query pure numeric values so non-numeric
  // entries (e.g. TEAM-..., ST-..., UUIDs) do not cause an invalid-bigint error for the whole batch.
  const numericChests = filterNumericChestNos(chestNos);

  if (numericChests.length > 0) {
    const chestChunks = await Promise.all(
      chunkArray(numericChests, CHUNK_SIZE).map((chunk) =>
        supabase.from('chest_no').select('chest_no, cic_no').in('chest_no', chunk)
      )
    );

    for (const res of chestChunks) {
      for (const row of res.data || []) {
        const ch = String(row.chest_no ?? '').trim();
        const cicNum = Number(row.cic_no);
        if (ch && Number.isFinite(cicNum) && cicNum > 0) {
          chestToCic.set(ch, String(cicNum));
          candidateCics.add(cicNum);
        }
      }
    }
  }

  for (const ch of chestNos) {
    if (UUID_RE.test(ch)) {
      uuidChests.push(ch);
      continue;
    }
    const stripped = ch.replace(/^(ST-|CH-)/i, '');
    if (NUMERIC_RE.test(stripped)) {
      const n = Number(stripped);
      if (Number.isSafeInteger(n) && n > 0) candidateCics.add(n);
    }
  }

  const cicList = Array.from(candidateCics);
  const [cicChunks, idChunks] = await Promise.all([
    cicList.length > 0
      ? Promise.all(
          chunkArray(cicList, CHUNK_SIZE).map((chunk) =>
            supabase.from('students').select('id, name, cic_no').in('cic_no', chunk)
          )
        )
      : Promise.resolve([]),
    uuidChests.length > 0
      ? Promise.all(
          chunkArray(uuidChests, CHUNK_SIZE).map((chunk) =>
            supabase.from('students').select('id, name, cic_no').in('id', chunk)
          )
        )
      : Promise.resolve([]),
  ]);

  const nameByCic = new Map<string, string>();
  const nameById = new Map<string, string>();
  for (const res of [...cicChunks, ...idChunks]) {
    for (const s of res.data || []) {
      const name = String(s.name || '').trim();
      if (!name) continue;
      if (s.id) nameById.set(String(s.id), name);
      if (s.cic_no != null) nameByCic.set(String(s.cic_no).trim(), name);
    }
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
