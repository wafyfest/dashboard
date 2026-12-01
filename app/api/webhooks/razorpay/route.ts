import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { parseTrackingToken } from '@/lib/utils/razorpayUrl';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error('Supabase credentials missing on server.');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature');
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    // 1. Signature Verification (if webhook secret is configured)
    if (webhookSecret) {
      if (!signature) {
        console.warn('⚠️ Razorpay webhook rejected: missing x-razorpay-signature header.');
        return NextResponse.json({ error: 'Missing signature header' }, { status: 400 });
      }

      const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');

      const isValid = crypto.timingSafeEqual(
        Buffer.from(signature, 'utf8'),
        Buffer.from(expectedSignature, 'utf8')
      );

      if (!isValid) {
        console.error('❌ Razorpay webhook rejected: signature mismatch.');
        return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
      }
    } else {
      console.warn('⚠️ Notice: RAZORPAY_WEBHOOK_SECRET not configured. Skipping signature verification in dev mode.');
    }

    let payload: Record<string, any>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const event = payload?.event;
    // We listen for payment.captured or payment_link.paid
    if (event !== 'payment.captured' && event !== 'payment_link.paid') {
      return NextResponse.json({ message: `Ignored event: ${event}` }, { status: 200 });
    }

    // Extract payment entity
    const payment =
      payload?.payload?.payment?.entity ||
      payload?.payload?.payment_link?.entity ||
      payload?.payment;

    if (!payment) {
      return NextResponse.json({ error: 'No payment entity found' }, { status: 400 });
    }

    const razorpayPaymentId = String(payment.id || '');
    const amountInPaise = Number(payment.amount || 0);
    const amountInRupees = Math.round(amountInPaise / 100);
    const notes = payment.notes || {};
    const email = payment.email || notes.email || null;
    const phone = payment.contact || notes.phone || null;
    const payerName = notes.payer__name || notes.payer_name || payment.card?.name || null;
    const rawCollegeStr = notes.select_your_college || '';
    const purpose = String(notes.purpose || '').trim();
    const anyRemarks = String(notes.any_remarks || payment.description || '').trim();

    // 2. Identify College Affiliation Number
    let afflNo: number | null = null;
    let token = parseTrackingToken(anyRemarks);

    if (token) {
      afflNo = token.afflNo;
    } else if (rawCollegeStr) {
      const match = rawCollegeStr.match(/^(\d+)\s*[-:]/);
      if (match) {
        afflNo = Number(match[1]);
      }
    }

    if (!afflNo || Number.isNaN(afflNo)) {
      console.warn('⚠️ Webhook received payment without recognizable college affiliation:', {
        razorpayPaymentId,
        rawCollegeStr,
        anyRemarks,
      });
      return NextResponse.json({
        warning: 'Could not match college affiliation from payload',
        payment_id: razorpayPaymentId,
      }, { status: 200 });
    }

    const sb = getAdminClient();

    // 3. Resolve Target Event (if token contains event code)
    let matchedItemId: number | null = null;
    let eventCode = token?.itemCode || null;

    if (eventCode) {
      const { data: itemData } = await sb
        .from('events')
        .select('item_id, item_code')
        .ilike('item_code', eventCode)
        .maybeSingle();

      if (itemData) {
        matchedItemId = Number(itemData.item_id);
        eventCode = itemData.item_code;
      }
    }

    const rawReasonCode = (token?.reasonCode || (purpose.toLowerCase().includes('fest') ? 'LATE' : 'GENERAL')).toLowerCase();
    const normalizedReason =
      rawReasonCode === 'replace' || rawReasonCode === 'replacement' ? 'replacement' :
      rawReasonCode === 'late' || rawReasonCode === 'late_fine' ? 'late_fine' :
      rawReasonCode === 'super' || rawReasonCode === 'super_fine' ? 'super_fine' :
      rawReasonCode === 'manual' || rawReasonCode === 'admin' || rawReasonCode === 'manual_fine' ? 'manual_fine' :
      rawReasonCode === 'appeal' ? 'appeal' :
      rawReasonCode === 'wsf_fund' ? 'wsf_fund' : 'general';

    // 4. Safe Atomic Reconciliation via Stored Procedure
    const { data: settleResult, error: settleErr } = await sb.rpc('reconcile_college_payment_tx', {
      p_affl_no: afflNo,
      p_amount: amountInRupees,
      p_reason: normalizedReason,
      p_rzp_id: razorpayPaymentId,
      p_token: anyRemarks || null,
      p_item_id: matchedItemId,
      p_event_code: eventCode,
      p_payer_name: payerName,
      p_payer_phone: phone,
      p_payer_email: email,
      p_raw_payload: payload,
    });

    if (settleErr) {
      console.error('❌ Error executing reconcile_college_payment_tx:', settleErr);
      return NextResponse.json({ error: settleErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      reconciliation: settleResult,
    }, { status: 200 });
  } catch (err: any) {
    console.error('❌ Unhandled Razorpay webhook exception:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
