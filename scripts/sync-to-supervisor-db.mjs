/**
 * Syncs reference & supervisor tables from the Main Fest DB (or a local backup dir)
 * into the Dedicated Supervisor Supabase DB.
 *
 * Usage:
 *   node scripts/sync-to-supervisor-db.mjs
 *   node scripts/sync-to-supervisor-db.mjs --from-backup backups/db_backup_20261130
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const mainUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const mainKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supUrl = process.env.SUPERVISOR_SUPABASE_URL;
const supKey = process.env.SUPERVISOR_SUPABASE_SERVICE_ROLE_KEY;

if (!supUrl || !supKey) {
  console.error('Missing SUPERVISOR_SUPABASE_URL or SUPERVISOR_SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const backupFlagIdx = process.argv.indexOf('--from-backup');
const backupDir = backupFlagIdx !== -1 ? process.argv[backupFlagIdx + 1] : null;

const mainDb = !backupDir && mainUrl && mainKey
  ? createClient(mainUrl, mainKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

const supDb = createClient(supUrl, supKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function fetchAllFromMain(table, selectCols = '*') {
  if (backupDir) {
    const file = path.resolve(process.cwd(), backupDir, `${table}.json`);
    if (!fs.existsSync(file)) {
      console.warn(`  [skip] Backup file not found: ${file}`);
      return [];
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  if (!mainDb) {
    throw new Error('Main DB credentials missing and --from-backup not provided.');
  }

  const all = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await mainDb
      .from(table)
      .select(selectCols)
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`Failed reading ${table} from main DB: ${error.message}`);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

async function upsertBatched(table, rows, onConflict) {
  if (!rows || rows.length === 0) {
    console.log(`  [${table}] 0 rows (skipped)`);
    return;
  }
  const batchSize = 500;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const { error } = await supDb.from(table).upsert(batch, { onConflict });
    if (error) {
      throw new Error(`Upsert error on ${table} (batch ${i}): ${error.message}`);
    }
  }
  console.log(`  [${table}] synced ${rows.length} rows`);
}

async function run() {
  console.log(`Syncing to Supervisor DB (${supUrl}) from ${backupDir ? `backup: ${backupDir}` : `main DB: ${mainUrl}`}...`);

  const colleges = await fetchAllFromMain('colleges', 'affl_no,name,short_name,place,created_at');
  await upsertBatched(
    'colleges',
    colleges.map(c => ({
      affl_no: c.affl_no,
      name: c.name,
      short_name: c.short_name,
      place: c.place ?? null,
      created_at: c.created_at ?? new Date().toISOString(),
    })),
    'affl_no'
  );

  const events = await fetchAllFromMain(
    'events',
    'item_id,item_code,name_eng,name_mal,phase,mode,category,tabulation,point_type,is_submission,is_screening,min_participants,max_participants,created_at'
  );
  await upsertBatched(
    'events',
    events.map(e => ({
      item_id: e.item_id,
      item_code: e.item_code,
      name_eng: e.name_eng,
      name_mal: e.name_mal,
      phase: e.phase,
      mode: e.mode ?? 'onstage',
      category: e.category ?? 'A',
      tabulation: e.tabulation ?? true,
      point_type: e.point_type ?? 'individual',
      is_submission: Boolean(e.is_submission),
      is_screening: Boolean(e.is_screening),
      min_participants: e.min_participants ?? 1,
      max_participants: e.max_participants ?? 1,
      created_at: e.created_at ?? new Date().toISOString(),
    })),
    'item_id'
  );

  const validAfflNos = new Set(colleges.map(c => c.affl_no));
  const students = (await fetchAllFromMain(
    'students',
    'id,name,cic_no,college_affl_no,class,phase,password,created_at'
  )).filter(s => validAfflNos.has(s.college_affl_no));
  await upsertBatched(
    'students',
    students.map(s => ({
      id: s.id,
      name: s.name,
      cic_no: s.cic_no ?? null,
      college_affl_no: s.college_affl_no ?? null,
      class: s.class ?? null,
      phase: s.phase ?? null,
      chest_no: s.chest_no ?? null,
      password: s.password ?? null,
      created_at: s.created_at ?? new Date().toISOString(),
    })),
    'id'
  );

  const chestNos = await fetchAllFromMain(
    'chest_no',
    'id,chest_no,cic_no,college_affl_no,created_at'
  );
  await upsertBatched(
    'chest_no',
    chestNos.map(c => ({
      id: c.id,
      chest_no: c.chest_no ?? null,
      cic_no: c.cic_no ?? null,
      college_affl_no: c.college_affl_no ?? null,
      created_at: c.created_at ?? new Date().toISOString(),
    })),
    'id'
  );

  const registrations = await fetchAllFromMain(
    'registrations',
    'id,item_id,college_affl_no,chest_no,cic_no,screening_status,created_at'
  );
  await upsertBatched(
    'registrations',
    registrations.map(r => ({
      id: r.id,
      item_id: r.item_id,
      college_affl_no: r.college_affl_no,
      chest_no: r.chest_no ?? null,
      cic_no: r.cic_no ?? null,
      screening_status: r.screening_status ?? 'pending',
      created_at: r.created_at ?? new Date().toISOString(),
    })),
    'id'
  );

  const stages = await fetchAllFromMain('stages', 'id,stage_number,name,location');
  await upsertBatched(
    'stages',
    stages.map(st => ({
      id: st.id,
      stage_number: st.stage_number,
      name: st.name,
      location: st.location ?? null,
    })),
    'id'
  );

  if (!backupDir) {
    const schedules = await fetchAllFromMain(
      'schedules',
      'id,item_id,stage_number,starting,ending,status,status_override,updated_at'
    );
    await upsertBatched('schedules', schedules, 'id');
  } else {
    console.log('  [schedules] skipped in --from-backup mode (no schedules.json in backup)');
  }

  const topics = await fetchAllFromMain('topics', '*');
  await upsertBatched(
    'topics',
    topics.map(t => ({
      id: t.id,
      created_at: t.created_at ?? new Date().toISOString(),
      item_id: t.item_id,
      outing_time: t.outing_time,
      closing_time: t.closing_time ?? null,
      hide: Boolean(t.hide),
      hide_supervisor: Boolean(t.hide_supervisor),
      topic: t.topic ?? null,
      description: t.description ?? null,
    })),
    'id'
  );

const DEFAULT_SUPERVISOR_CODES = [
  { code: 'FSV01', cic_no: '16418', supervisor_name: 'ABDUL FATHAH PP', college_affl_no: 117, is_active: true },
  { code: 'FSV02', cic_no: '14064', supervisor_name: 'ALFAS PM', college_affl_no: 51, is_active: true },
  { code: 'FSV03', cic_no: '17197', supervisor_name: 'MUHEMMAD RAZI', college_affl_no: 47, is_active: true },
  { code: 'FSV04', cic_no: '17042', supervisor_name: 'ABUBAKAR MOIDEEN A P', college_affl_no: 76, is_active: true },
  { code: 'FSV05', cic_no: '15211', supervisor_name: 'ABDURAHEMAN', college_affl_no: 17, is_active: true },
  { code: 'FSV06', cic_no: '16755', supervisor_name: 'MUHAMMED SALIH VK', college_affl_no: 4, is_active: true },
  { code: 'FSV07', cic_no: '13113', supervisor_name: 'RAMEEZ ASHRAF', college_affl_no: 131, is_active: true },
  { code: 'FSV08', cic_no: '13680', supervisor_name: 'MOHAMMED SHAHAL OT', college_affl_no: 11, is_active: true },
  { code: 'FSV09', cic_no: '16490', supervisor_name: 'MOHAMED JASIM K', college_affl_no: 126, is_active: true },
  { code: 'FSV10', cic_no: '13697', supervisor_name: 'MUHAMMED NASIL KP', college_affl_no: 129, is_active: true },
  { code: 'FSV11', cic_no: '13758', supervisor_name: 'UNAIS', college_affl_no: 127, is_active: true },
  { code: 'FSV12', cic_no: '14678', supervisor_name: 'JASIR AJNAS', college_affl_no: 1, is_active: true },
  { code: 'FSV13', cic_no: '17040', supervisor_name: 'ABDULLA ABOOBACKER', college_affl_no: 123, is_active: true },
  { code: 'FSV14', cic_no: '13791', supervisor_name: 'MUHAMMED BILAL AT', college_affl_no: 134, is_active: true },
  { code: 'FSV15', cic_no: '13929', supervisor_name: 'MUHAMMED MUBEEN K', college_affl_no: 32, is_active: true },
  { code: 'FSV16', cic_no: '13678', supervisor_name: 'MOHAMMED SINAN P', college_affl_no: 2, is_active: true },
  { code: 'FSV17', cic_no: '15092', supervisor_name: 'MUHAMMED ZUWAIN', college_affl_no: 33, is_active: true },
  { code: 'FSV18', cic_no: '14662', supervisor_name: 'NAFIH OP', college_affl_no: 21, is_active: true },
  { code: 'FSV19', cic_no: '13993', supervisor_name: 'MOHAMMED DILSHAD KT', college_affl_no: 35, is_active: true },
  { code: 'FSV20', cic_no: '15471', supervisor_name: 'DILSHAD MK', college_affl_no: 85, is_active: true },
  { code: 'FSV21', cic_no: '15308', supervisor_name: 'MUHAMMED MARZOOQ', college_affl_no: 54, is_active: true },
  { code: 'FSV22', cic_no: '13683', supervisor_name: 'SAYED ABDULLAH ZAIDAN', college_affl_no: 115, is_active: true },
  { code: 'FSV23', cic_no: '13694', supervisor_name: 'SAYED AHMED FATHIH', college_affl_no: 101, is_active: true },
];

  let seededCodes = false;
  if (!backupDir) {
    try {
      const supCodes = await fetchAllFromMain('supervisor_codes', '*');
      if (supCodes.length > 0) {
        await upsertBatched('supervisor_codes', supCodes, 'code');
        seededCodes = true;
      }
    } catch (e) {
      console.warn(`  [supervisor_codes] main DB read skipped (${e.message})`);
    }

    try {
      const supAtt = await fetchAllFromMain('supervisor_attendance', '*');
      await upsertBatched('supervisor_attendance', supAtt, 'college_affl_no,item_id,registration_id');
    } catch (e) {
      console.warn(`  [supervisor_attendance] skipped (${e.message})`);
    }
  }

  if (!seededCodes) {
    await upsertBatched('supervisor_codes', DEFAULT_SUPERVISOR_CODES, 'code');
  }

  // Student Portal Read-Replica tables
  try {
    const festSettings = await fetchAllFromMain(
      'fest_settings',
      'id,fest_name,reg_deadline,fine_deadline,rulebook_url,volunteer_reg_locked,hall_ticket_download_enabled,hall_ticket_mode,schedule_locked,replacement_fee,replacement_locked,fine_payment_blocked,appeal_locked'
    );
    await upsertBatched('fest_settings', festSettings, 'id');
  } catch (e) {
    console.warn(`  [fest_settings] skipped (${e.message})`);
  }

  try {
    const deadlines = await fetchAllFromMain('event_deadline_settings', '*');
    await upsertBatched(
      'event_deadline_settings',
      deadlines.map(d => ({
        id: d.id,
        mode: d.mode ?? null,
        phase: d.phase ?? null,
        reg_deadline: d.reg_deadline ?? null,
        fine_deadline: d.fine_deadline ?? null,
        super_fine_deadline: d.super_fine_deadline ?? null,
        link_submission_deadline: d.link_submission_deadline ?? null,
        updated_at: d.updated_at ?? null,
      })),
      'id'
    );
  } catch (e) {
    console.warn(`  [event_deadline_settings] skipped (${e.message})`);
  }

  try {
    const announcements = await fetchAllFromMain('announcements', '*');
    await upsertBatched('announcements', announcements, 'id');
  } catch (e) {
    console.warn(`  [announcements] skipped (${e.message})`);
  }

  try {
    const results = await fetchAllFromMain(
      'results',
      'id,item_id,code_letter,college_affl_no,chest_no,mark_percentage,grade,rank,points,published,best_in_fest,created_at'
    );
    await upsertBatched('results', results, 'id');
  } catch (e) {
    console.warn(`  [results] skipped (${e.message})`);
  }

  try {
    const pointsMatrix = await fetchAllFromMain('points_matrix', '*');
    await upsertBatched('points_matrix', pointsMatrix, 'id');
  } catch (e) {
    console.warn(`  [points_matrix] skipped (${e.message})`);
  }

  try {
    const notableStars = await fetchAllFromMain('notable_stars', '*');
    await upsertBatched('notable_stars', notableStars, 'award_key');
  } catch (e) {
    console.warn(`  [notable_stars] skipped (${e.message})`);
  }

  console.log('Done! Supervisor DB is in sync.');
}

run().catch(err => {
  console.error('Sync failed:', err);
  process.exit(1);
});
