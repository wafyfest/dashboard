/**
 * Razorpay Payment Reconciliation Script
 * 
 * Reconciles payments made on Razorpay (when webhooks were not active)
 * with the WSF database ledger and clears fine flags.
 * 
 * Usage:
 *   1. Check currently fined colleges:
 *      node scripts/reconcile-razorpay-payments.mjs --status
 * 
 *   2. Reconcile single payment manually:
 *      node scripts/reconcile-razorpay-payments.mjs --pay-id pay_XYZ123 --affl 101 --amount 200 --token WSF-101-LATE-SE091
 * 
 *   3. Reconcile from Razorpay export CSV:
 *      node scripts/reconcile-razorpay-payments.mjs --csv path/to/razorpay_export.csv
 * 
 *   4. Reconcile directly via Razorpay API (requires RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in .env):
 *      node scripts/reconcile-razorpay-payments.mjs --fetch-api
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Load env
if (fs.existsSync('.env.local')) {
  dotenv.config({ path: '.env.local' });
} else {
  dotenv.config();
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials in environment.');
  process.exit(1);
}

const sb = createClient(supabaseUrl, supabaseKey);

function parseTrackingToken(remarks) {
  if (!remarks) return null;
  const match = String(remarks).trim().match(/^WSF-(\d+)-(LATE|SUPER|REPLACE|APPEAL|ADMIN|FUND|ALL)(?:-([A-Z0-9]+))?/i);
  if (!match) return null;
  return {
    afflNo: Number(match[1]),
    reasonCode: match[2].toUpperCase(),
    itemCode: match[3]?.toUpperCase(),
  };
}

function parseCollegeAffl(rawCollegeStr) {
  if (!rawCollegeStr) return null;
  const match = String(rawCollegeStr).match(/^(\d+)\s*[-:]/);
  return match ? Number(match[1]) : null;
}

async function reconcilePayment({
  payId,
  afflNo,
  amount,
  reason = 'late_fine',
  token = null,
  itemCode = null,
  payerName = null,
  phone = null,
  email = null,
  rawPayload = null
}) {
  let matchedItemId = null;
  let resolvedEventCode = itemCode;

  if (resolvedEventCode) {
    const { data: itemData } = await sb
      .from('events')
      .select('item_id, item_code')
      .ilike('item_code', resolvedEventCode)
      .maybeSingle();

    if (itemData) {
      matchedItemId = Number(itemData.item_id);
      resolvedEventCode = itemData.item_code;
    }
  }

  const { data, error } = await sb.rpc('reconcile_college_payment_tx', {
    p_affl_no: afflNo,
    p_amount: Math.round(Number(amount)),
    p_reason: reason.toLowerCase(),
    p_rzp_id: payId,
    p_token: token || null,
    p_item_id: matchedItemId,
    p_event_code: resolvedEventCode,
    p_payer_name: payerName,
    p_payer_phone: phone,
    p_payer_email: email,
    p_raw_payload: rawPayload || { source: 'reconcile_script', payId, amount },
  });

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, result: data };
}

async function showStatus() {
  console.log('\n📊 --- CURRENT FINE & PAYMENT STATUS ---');
  const { data: cols } = await sb
    .from('colleges')
    .select('affl_no, name, fine_status, manual_fine_amount')
    .eq('fine_status', true)
    .order('affl_no');

  console.log(`Found ${cols?.length || 0} colleges with active fine_status = true:`);
  if (cols?.length) {
    for (const c of cols) {
      const { data: late } = await sb
        .from('late_registrations')
        .select('item_id, fine_amount, is_waived')
        .eq('college_affl_no', c.affl_no)
        .eq('is_waived', false);

      const totalLate = late?.reduce((acc, l) => acc + (l.fine_amount || 0), 0) || 0;
      console.log(`  • College #${c.affl_no} (${c.name}): Pending Late Fines: ₹${totalLate} (${late?.length || 0} events), Manual Fine: ₹${c.manual_fine_amount || 0}`);
    }
  }

  const { data: payments } = await sb
    .from('college_payments')
    .select('id, college_affl_no, amount, razorpay_payment_id, status, created_at')
    .order('created_at', { ascending: false })
    .limit(10);

  console.log(`\nRecent payments in ledger (${payments?.length || 0}):`);
  payments?.forEach(p => {
    console.log(`  • [${p.status.toUpperCase()}] College #${p.college_affl_no} - ₹${p.amount} (Rzp ID: ${p.razorpay_payment_id})`);
  });
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' || char === "'") {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

async function processCSV(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(`❌ File not found: ${filePath}`);
    return;
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) {
    console.error('❌ CSV file has no data rows.');
    return;
  }

  const header = parseCSVLine(lines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
  console.log(`📄 Parsing CSV (${lines.length - 1} rows)...`);
  console.log(`Headers found: ${header.join(', ')}`);

  let countSuccess = 0;
  let countFailed = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    const row = {};
    header.forEach((h, idx) => {
      row[h] = cols[idx] || '';
    });

    const payId = row.payment_id || row.id || row.razorpay_payment_id;
    const rawAmount = Number(row.amount || 0);
    // Razorpay reports amount either in Rupees or Paise depending on export
    const amount = rawAmount > 50000 ? Math.round(rawAmount / 100) : rawAmount;
    const remarks = row.any_remarks || row.remarks || row.description || row.notes_any_remarks || '';
    const collegeStr = row.select_your_college || row.notes_select_your_college || row.college || '';
    const payerName = row.name || row.payer_name || row.notes_payer__name || '';
    const phone = row.contact || row.phone || '';
    const email = row.email || '';

    let afflNo = null;
    let itemCode = null;
    let token = parseTrackingToken(remarks);

    if (token) {
      afflNo = token.afflNo;
      itemCode = token.itemCode;
    } else {
      afflNo = parseCollegeAffl(collegeStr);
    }

    if (!payId || !afflNo || !amount) {
      console.warn(`⚠️ Row ${i}: Skipped (Missing payId, afflNo, or amount). Affl: ${afflNo}, PayID: ${payId}, Amount: ${amount}`);
      countFailed++;
      continue;
    }

    console.log(`⏳ Reconciling Row ${i}: College #${afflNo}, ₹${amount}, PayID: ${payId}`);
    const res = await reconcilePayment({
      payId,
      afflNo,
      amount,
      token: remarks,
      itemCode,
      payerName,
      phone,
      email,
      rawPayload: row
    });

    if (res.success) {
      console.log(`  ✅ Successfully settled:`, res.result);
      countSuccess++;
    } else {
      console.error(`  ❌ Failed:`, res.error);
      countFailed++;
    }
  }

  console.log(`\n🎉 CSV Reconciliation Finished: ${countSuccess} succeeded, ${countFailed} failed/skipped.`);
}

async function fetchFromRazorpayAPI() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    console.error('❌ RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing from environment.');
    console.log('Add them to your .env.local file:');
    console.log('  RAZORPAY_KEY_ID=rzp_live_xxxxxxxx');
    console.log('  RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxx');
    return;
  }

  console.log('🔄 Fetching recent captured payments from Razorpay API...');
  const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  
  const res = await fetch('https://api.razorpay.com/v1/payments?count=100', {
    headers: { Authorization: authHeader }
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`❌ Razorpay API error (${res.status}):`, errText);
    return;
  }

  const json = await res.json();
  const items = json.items || [];
  console.log(`Found ${items.length} total payments in Razorpay.`);

  let reconciled = 0;
  for (const item of items) {
    if (item.status !== 'captured') continue;

    const notes = item.notes || {};
    const remarks = notes.any_remarks || item.description || '';
    const collegeStr = notes.select_your_college || '';

    let afflNo = null;
    let itemCode = null;
    const token = parseTrackingToken(remarks);

    if (token) {
      afflNo = token.afflNo;
      itemCode = token.itemCode;
    } else {
      afflNo = parseCollegeAffl(collegeStr);
    }

    if (!afflNo) continue; // Not a college payment

    const amountInRupees = Math.round(item.amount / 100);
    console.log(`⏳ Found College #${afflNo} payment: ₹${amountInRupees} (ID: ${item.id})`);

    const result = await reconcilePayment({
      payId: item.id,
      afflNo,
      amount: amountInRupees,
      token: remarks,
      itemCode,
      payerName: notes.payer__name || item.card?.name || notes.payer_name,
      phone: item.contact,
      email: item.email,
      rawPayload: item
    });

    if (result.success) {
      console.log(`  ✅ Reconciled payment ${item.id}:`, result.result);
      reconciled++;
    } else {
      console.error(`  ❌ Failed to reconcile ${item.id}:`, result.error);
    }
  }

  console.log(`\n🎉 Processed ${reconciled} college payments from Razorpay API.`);
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--status') || args.length === 0) {
    await showStatus();
    return;
  }

  if (args.includes('--fetch-api')) {
    await fetchFromRazorpayAPI();
    return;
  }

  const csvIdx = args.indexOf('--csv');
  if (csvIdx !== -1 && args[csvIdx + 1]) {
    await processCSV(args[csvIdx + 1]);
    return;
  }

  const payIdIdx = args.indexOf('--pay-id');
  const afflIdx = args.indexOf('--affl');
  const amountIdx = args.indexOf('--amount');
  const tokenIdx = args.indexOf('--token');

  if (payIdIdx !== -1 && afflIdx !== -1 && amountIdx !== -1) {
    const payId = args[payIdIdx + 1];
    const afflNo = Number(args[afflIdx + 1]);
    const amount = Number(args[amountIdx + 1]);
    const token = tokenIdx !== -1 ? args[tokenIdx + 1] : null;

    let itemCode = null;
    if (token) {
      const parsed = parseTrackingToken(token);
      if (parsed) itemCode = parsed.itemCode;
    }

    console.log(`⏳ Reconciling single payment: PayID=${payId}, Affl=#${afflNo}, Amount=₹${amount}, Token=${token}`);
    const res = await reconcilePayment({
      payId,
      afflNo,
      amount,
      token,
      itemCode
    });

    if (res.success) {
      console.log('✅ Payment successfully reconciled:', res.result);
    } else {
      console.error('❌ Failed to reconcile:', res.error);
    }
    return;
  }

  console.log('Unknown options. Use --status, --csv <file>, --fetch-api, or --pay-id <id> --affl <num> --amount <val>');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
