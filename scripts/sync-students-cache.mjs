import { createClient } from '@supabase/supabase-js';

const mainUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const mainServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const gameUrl = process.env.NEXT_PUBLIC_GAME_SUPABASE_URL;
const gameServiceKey = process.env.GAME_SUPABASE_SERVICE_ROLE_KEY;
const rawDriveFolder = process.env.NEXT_PUBLIC_STUDENT_DRIVE_FOLDER_ID || '';

if (!mainUrl || !mainServiceKey) {
  console.error('Missing Main Supabase env vars (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
  process.exit(1);
}
if (!gameUrl || !gameServiceKey) {
  console.error('Missing Secondary Supabase env vars (NEXT_PUBLIC_GAME_SUPABASE_URL / GAME_SUPABASE_SERVICE_ROLE_KEY).');
  process.exit(1);
}

function extractDriveFolderId(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  const folderMatch = val.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idMatch = val.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) return idMatch[1];
  return val;
}

function normalizeCicKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/\.[^.]+$/, '')
    .replace(/^(ST-|CH-)/i, '')
    .trim()
    .toUpperCase();
}

async function fetchDriveIndex(folderId) {
  const map = new Map();
  if (!folderId) return map;
  try {
    const res = await fetch(
      `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`
    );
    if (!res.ok) return map;
    const html = await res.text();
    const re = /id="entry-([^"]+)"[\s\S]*?class="flip-entry-title">([^<]+)</g;
    let match;
    while ((match = re.exec(html)) !== null) {
      const fileId = match[1];
      const filename = match[2];
      const key = normalizeCicKey(filename);
      if (fileId && key && !map.has(key)) {
        map.set(key, fileId);
      }
    }
  } catch (err) {
    console.warn('Could not index Google Drive folder (continuing without drive_file_id):', err.message);
  }
  return map;
}

async function main() {
  const mainDb = createClient(mainUrl, mainServiceKey, { auth: { persistSession: false } });
  const gameDb = createClient(gameUrl, gameServiceKey, { auth: { persistSession: false } });

  console.log('1/4 Fetching colleges from Main Supabase...');
  const { data: colleges, error: colErr } = await mainDb
    .from('colleges')
    .select('affl_no, name');
  if (colErr) throw colErr;

  const collegeMap = new Map();
  for (const c of colleges || []) {
    if (c.affl_no != null) {
      collegeMap.set(String(c.affl_no).trim(), String(c.name || `Campus ${c.affl_no}`).trim());
    }
  }
  console.log(`Loaded ${collegeMap.size} colleges.`);

  console.log('2/4 Fetching students from Main Supabase...');
  const allStudents = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await mainDb
      .from('students')
      .select('cic_no, name, college_affl_no')
      .range(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    allStudents.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  console.log(`Loaded ${allStudents.length} students.`);

  const folderId = extractDriveFolderId(rawDriveFolder);
  console.log(folderId ? `3/4 Indexing Google Drive folder (${folderId})...` : '3/4 Skipping Drive index (no folder ID)...');
  const driveMap = await fetchDriveIndex(folderId);
  console.log(`Indexed ${driveMap.size} student photos from Drive.`);

  // Deduplicate by cicno
  const deduped = new Map();
  for (const s of allStudents) {
    const cicno = String(s.cic_no ?? '').trim();
    if (!cicno) continue;
    const affNo = String(s.college_affl_no ?? '').trim();
    const collegeName = collegeMap.get(affNo) || `Campus AFF-${affNo}`;
    const driveFileId = driveMap.get(normalizeCicKey(cicno)) || null;

    deduped.set(cicno, {
      cicno,
      student_name: String(s.name || 'Student').trim(),
      college_name: collegeName,
      aff_no: affNo,
      drive_file_id: driveFileId,
    });
  }

  const rows = Array.from(deduped.values());
  console.log(`4/4 Upserting ${rows.length} rows into Secondary Supabase students_cache...`);

  const batchSize = 500;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const { error } = await gameDb
      .from('students_cache')
      .upsert(chunk, { onConflict: 'cicno' });
    if (error) throw error;
    console.log(`  Synced ${Math.min(i + batchSize, rows.length)} / ${rows.length}`);
  }

  console.log('Done! students_cache is fully populated.');
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
