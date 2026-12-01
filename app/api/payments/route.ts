import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireServerRole(['admin', 'convenor', 'college']);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(req.url);
    const requestedAffl = searchParams.get('afflNo');

    let query = auth.db
      .from('college_payments')
      .select('*, college:colleges(affl_no, name), event:events!college_payments_item_id_fkey(item_id, item_code, name_eng)')
      .order('created_at', { ascending: false })
      .limit(500);

    if (auth.role === 'college') {
      if (!auth.collegeAfflNo) {
        return NextResponse.json({ error: 'College affiliation missing on session.' }, { status: 403 });
      }
      query = query.eq('college_affl_no', auth.collegeAfflNo);
    } else if (requestedAffl) {
      query = query.eq('college_affl_no', Number(requestedAffl));
    }

    const statusFilter = searchParams.get('status');
    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    const reasonFilter = searchParams.get('reason');
    if (reasonFilter && reasonFilter !== 'all') {
      query = query.eq('payment_reason', reasonFilter);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ payments: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireServerRole(['admin', 'convenor', 'college']);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const collegeAfflNo =
      auth.role === 'college' ? auth.collegeAfflNo : Number(body?.collegeAfflNo);

    if (!collegeAfflNo || Number.isNaN(collegeAfflNo)) {
      return NextResponse.json({ error: 'Valid college affiliation number is required.' }, { status: 400 });
    }

    const amount = Math.max(0, Number(body?.amount) || 0);
    if (amount <= 0) {
      return NextResponse.json({ error: 'Payment amount must be greater than zero.' }, { status: 400 });
    }

    const razorpayPaymentId = body?.razorpayPaymentId ? String(body.razorpayPaymentId).trim() : null;
    const rawReason = String(body?.paymentReason || 'late_fine').toLowerCase().trim();
    const paymentReason =
      rawReason === 'replace' || rawReason === 'replacement' ? 'replacement' :
      rawReason === 'late' || rawReason === 'late_fine' ? 'late_fine' :
      rawReason === 'super' || rawReason === 'super_fine' ? 'super_fine' :
      rawReason === 'manual' || rawReason === 'admin' || rawReason === 'manual_fine' ? 'manual_fine' :
      rawReason === 'appeal' ? 'appeal' :
      rawReason === 'wsf_fund' ? 'wsf_fund' : 'general';

    const rawItemId = body?.itemId != null && body?.itemId !== '' ? Number(body.itemId) : NaN;
    let itemId: number | null = Number.isInteger(rawItemId) && rawItemId > 0 ? rawItemId : null;
    const eventCode = body?.eventCode ? String(body.eventCode).trim() : null;
    const notes = body?.notes ? String(body.notes).trim() : null;
    const receiptUrl = body?.receiptUrl ? String(body.receiptUrl).trim() : null;

    // If Admin is submitting/recording a payment, settle directly via stored procedure
    if (auth.role === 'admin' || auth.role === 'convenor') {
      const { data, error } = await auth.db.rpc('reconcile_college_payment_tx', {
        p_affl_no: collegeAfflNo,
        p_amount: amount,
        p_reason: paymentReason,
        p_rzp_id: razorpayPaymentId || `MANUAL-${Date.now()}`,
        p_token: body?.trackingToken || null,
        p_item_id: itemId,
        p_event_code: eventCode,
        p_payer_name: body?.payerName || 'Admin Recorded',
        p_payer_phone: body?.phone || null,
        p_payer_email: body?.email || null,
        p_raw_payload: body,
      });

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, reconciliation: data });
    }

    // If College is submitting reference: verify fine payment is not blocked by administration
    if (auth.role === 'college' && paymentReason !== 'replacement') {
      const { data: festSet } = await auth.db
        .from('fest_settings')
        .select('fine_payment_blocked')
        .eq('id', 1)
        .maybeSingle();

      if (festSet?.fine_payment_blocked) {
        return NextResponse.json(
          { error: 'Online fine payments are currently suspended by the fest administration.' },
          { status: 403 }
        );
      }
    }

    // Check if a payment with this razorpayPaymentId already exists (case-insensitive)
    if (razorpayPaymentId) {
      const { data: existingPay } = await auth.db
        .from('college_payments')
        .select('*')
        .ilike('razorpay_payment_id', razorpayPaymentId)
        .maybeSingle();

      if (existingPay) {
        if (Number(existingPay.college_affl_no) !== Number(collegeAfflNo)) {
          return NextResponse.json(
            { error: 'This Payment ID has already been submitted by another institution.' },
            { status: 409 }
          );
        }
        // If already exists for this college, attach the receipt_url if missing and return existing
        if (receiptUrl && !existingPay.receipt_url) {
          await auth.db
            .from('college_payments')
            .update({ receipt_url: receiptUrl, updated_at: new Date().toISOString() })
            .eq('id', existingPay.id);
        }
        return NextResponse.json({ success: true, payment: { ...existingPay, receipt_url: receiptUrl || existingPay.receipt_url } });
      }
    }

    const trackingToken = body?.trackingToken ? String(body.trackingToken).trim() : null;

    if (itemId !== null) {
      const { data: eventExists } = await auth.db
        .from('events')
        .select('item_id')
        .eq('item_id', itemId)
        .maybeSingle();
      if (!eventExists) {
        itemId = null;
      }
    }

    const { data, error } = await auth.db
      .from('college_payments')
      .insert({
        college_affl_no: collegeAfflNo,
        amount,
        payment_reason: paymentReason,
        payment_method: 'razorpay',
        razorpay_payment_id: razorpayPaymentId,
        tracking_token: trackingToken,
        item_id: itemId,
        event_code: eventCode,
        receipt_url: receiptUrl,
        status: 'pending',
        notes: notes || 'Submitted by college coordinator for verification',
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, payment: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireServerRole(['admin']);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const action = body?.action as string;

    if (action === 'allocate_payment') {
      const paymentId = String(body?.paymentId || '');
      const targetItemId = Number(body?.itemId);
      const afflNo = Number(body?.collegeAfflNo);

      if (!paymentId || !targetItemId || !afflNo) {
        return NextResponse.json({ error: 'paymentId, itemId, and collegeAfflNo are required.' }, { status: 400 });
      }

      // Mark the late registration as PAID for target item (not waived)
      await auth.db
        .from('late_registrations')
        .update({
          is_paid: true,
          paid_at: new Date().toISOString(),
          payment_id: paymentId,
        })
        .eq('college_affl_no', afflNo)
        .eq('item_id', targetItemId);

      // Re-evaluate college fine status (unsettled = neither waived nor paid)
      const { data: remainingLate } = await auth.db
        .from('late_registrations')
        .select('id')
        .eq('college_affl_no', afflNo)
        .eq('is_waived', false)
        .eq('is_paid', false)
        .limit(1);

      const { data: col } = await auth.db
        .from('colleges')
        .select('manual_fine_amount')
        .eq('affl_no', afflNo)
        .maybeSingle();

      const shouldBeFineStatus = Boolean(
        (remainingLate && remainingLate.length > 0) ||
        (col && (col.manual_fine_amount || 0) > 0)
      );

      await auth.db.from('colleges').update({ fine_status: shouldBeFineStatus }).eq('affl_no', afflNo);

      // Update payment allocation
      const { data, error } = await auth.db
        .from('college_payments')
        .update({
          allocated_to_item_id: targetItemId,
          item_id: targetItemId,
          status: 'verified',
          settled_at: new Date().toISOString(),
          notes: `Manually allocated to Item #${targetItemId} by Admin`,
        })
        .eq('id', paymentId)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, payment: data });
    }

    if (action === 'verify_payment') {
      const paymentId = String(body?.paymentId || '');
      if (!paymentId) {
        return NextResponse.json({ error: 'paymentId is required.' }, { status: 400 });
      }

      // Fetch existing payment record first to get college and details
      const { data: existingPay, error: fetchErr } = await auth.db
        .from('college_payments')
        .select('*')
        .eq('id', paymentId)
        .maybeSingle();

      if (fetchErr || !existingPay) {
        return NextResponse.json({ error: fetchErr?.message || 'Payment not found.' }, { status: 404 });
      }

      const afflNo = Number(body?.collegeAfflNo || existingPay.college_affl_no);
      let targetItemId = body?.itemId != null && Number(body.itemId) > 0 ? Number(body.itemId) : (existingPay.allocated_to_item_id || existingPay.item_id || null);

      const normalizedPayReason = (existingPay.payment_reason || '').toLowerCase();
      // Settle late fine registrations if applicable (including bulk 'all'/'general' payments)
      const isLateFineReason = ['late_fine', 'super_fine', 'fine', 'appeal', 'all', 'general', 'late', 'super'].includes(normalizedPayReason);
      const isBulkSettlement = ['all', 'general'].includes(normalizedPayReason) && !(body?.itemId != null && Number(body.itemId) > 0) && !existingPay.allocated_to_item_id && !existingPay.item_id;

      if (isLateFineReason && afflNo) {
        if (isBulkSettlement) {
          // Settle unpaid late_registrations up to the paid amount (or all if amount covers them)
          const { data: unpaidLates } = await auth.db
            .from('late_registrations')
            .select('id, fine_amount')
            .eq('college_affl_no', afflNo)
            .eq('is_waived', false)
            .eq('is_paid', false)
            .order('created_at', { ascending: true });

          let remainingCredit = Number(existingPay.amount) || 0;
          const idsToMarkPaid: string[] = [];
          for (const lr of (unpaidLates || [])) {
            const amt = Number(lr.fine_amount) || 0;
            if (remainingCredit >= amt || idsToMarkPaid.length === 0) {
              idsToMarkPaid.push(lr.id);
              remainingCredit = Math.max(0, remainingCredit - amt);
            }
            if (remainingCredit <= 0) break;
          }

          if (idsToMarkPaid.length > 0) {
            await auth.db
              .from('late_registrations')
              .update({
                is_paid: true,
                paid_at: new Date().toISOString(),
                payment_id: paymentId,
              })
              .in('id', idsToMarkPaid);
          }

          // Deduct any remaining credit from manual_fine_amount if present
          if (remainingCredit > 0) {
            const { data: colManual } = await auth.db
              .from('colleges')
              .select('manual_fine_amount')
              .eq('affl_no', afflNo)
              .maybeSingle();
            if (colManual && Number(colManual.manual_fine_amount) > 0) {
              const newManual = Math.max(0, Number(colManual.manual_fine_amount) - remainingCredit);
              await auth.db.from('colleges').update({ manual_fine_amount: newManual }).eq('affl_no', afflNo);
            }
          }
        } else {
          // If targetItemId is not yet determined, find the earliest unpaid late registration for this college
          if (!targetItemId) {
            const { data: pendingLate } = await auth.db
              .from('late_registrations')
              .select('id, item_id')
              .eq('college_affl_no', afflNo)
              .eq('is_waived', false)
              .eq('is_paid', false)
              .order('created_at', { ascending: true })
              .limit(1);

            if (pendingLate && pendingLate.length > 0) {
              targetItemId = Number(pendingLate[0].item_id);
            }
          }

          // Mark the late registration(s) as paid
          if (targetItemId) {
            await auth.db
              .from('late_registrations')
              .update({
                is_paid: true,
                paid_at: new Date().toISOString(),
                payment_id: paymentId,
              })
              .eq('college_affl_no', afflNo)
              .eq('item_id', targetItemId);
          } else {
            // If still no specific item, mark the earliest unpaid registration for this college
            const { data: earliestLate } = await auth.db
              .from('late_registrations')
              .select('id')
              .eq('college_affl_no', afflNo)
              .eq('is_waived', false)
              .eq('is_paid', false)
              .order('created_at', { ascending: true })
              .limit(1);

            if (earliestLate && earliestLate.length > 0) {
              await auth.db
                .from('late_registrations')
                .update({
                  is_paid: true,
                  paid_at: new Date().toISOString(),
                  payment_id: paymentId,
                })
                .eq('id', earliestLate[0].id);
            }
          }
        }

        // Re-evaluate college fine status (unsettled = neither waived nor paid)
        const { data: remainingLate } = await auth.db
          .from('late_registrations')
          .select('id')
          .eq('college_affl_no', afflNo)
          .eq('is_waived', false)
          .eq('is_paid', false)
          .limit(1);

        const { data: col } = await auth.db
          .from('colleges')
          .select('manual_fine_amount')
          .eq('affl_no', afflNo)
          .maybeSingle();

        const shouldBeFineStatus = Boolean(
          (remainingLate && remainingLate.length > 0) ||
          (col && (col.manual_fine_amount || 0) > 0)
        );

        await auth.db.from('colleges').update({ fine_status: shouldBeFineStatus }).eq('affl_no', afflNo);
      }

      // Handle manual fine deduction if reason is manual_fine
      if (existingPay.payment_reason === 'manual_fine' && afflNo) {
        const { data: col } = await auth.db
          .from('colleges')
          .select('manual_fine_amount')
          .eq('affl_no', afflNo)
          .maybeSingle();

        const currentManual = Number(col?.manual_fine_amount) || 0;
        const newManual = Math.max(0, currentManual - (Number(existingPay.amount) || 0));

        const { data: remainingLate } = await auth.db
          .from('late_registrations')
          .select('id')
          .eq('college_affl_no', afflNo)
          .eq('is_waived', false)
          .eq('is_paid', false)
          .limit(1);

        const shouldBeFine = Boolean(newManual > 0 || (remainingLate && remainingLate.length > 0));

        await auth.db
          .from('colleges')
          .update({
            manual_fine_amount: newManual,
            fine_status: shouldBeFine,
          })
          .eq('affl_no', afflNo);
      }

      // Update the college payment record to verified
      const { data, error } = await auth.db
        .from('college_payments')
        .update({
          status: 'verified',
          allocated_to_item_id: targetItemId || existingPay.allocated_to_item_id,
          item_id: targetItemId || existingPay.item_id,
          settled_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          notes: body?.notes || 'Payment verified by administrator',
        })
        .eq('id', paymentId)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      // If this was a replacement payment, also verify any linked replacements
      if (data && data.payment_reason === 'replacement') {
        if (data.razorpay_payment_id) {
          await auth.db
            .from('replacements')
            .update({
              payment_status: 'verified',
              payment_id: data.id,
              updated_at: new Date().toISOString(),
            })
            .eq('razorpay_payment_id', data.razorpay_payment_id);
        }
        await auth.db
          .from('replacements')
          .update({
            payment_status: 'verified',
            payment_id: data.id,
            updated_at: new Date().toISOString(),
          })
          .eq('payment_id', data.id);
      }

      return NextResponse.json({ success: true, payment: data });
    }

    if (action === 'reject_payment') {
      const paymentId = String(body?.paymentId || '');
      const reason = String(body?.reason || 'Rejected by administration').trim();

      if (!paymentId) {
        return NextResponse.json({ error: 'paymentId is required.' }, { status: 400 });
      }

      // Fetch payment before rejecting to check linked college and items
      const { data: existingPay } = await auth.db
        .from('college_payments')
        .select('*')
        .eq('id', paymentId)
        .maybeSingle();

      // If any late registrations were linked to this payment, unlink them and mark unpaid
      await auth.db
        .from('late_registrations')
        .update({
          is_paid: false,
          paid_at: null,
          payment_id: null,
        })
        .eq('payment_id', paymentId);

      // Re-evaluate fine status for this college
      if (existingPay?.college_affl_no) {
        const affl = existingPay.college_affl_no;
        const { data: remainingLate } = await auth.db
          .from('late_registrations')
          .select('id')
          .eq('college_affl_no', affl)
          .eq('is_waived', false)
          .eq('is_paid', false)
          .limit(1);

        const { data: col } = await auth.db
          .from('colleges')
          .select('manual_fine_amount')
          .eq('affl_no', affl)
          .maybeSingle();

        const shouldBeFine = Boolean(
          (remainingLate && remainingLate.length > 0) ||
          (col && (col.manual_fine_amount || 0) > 0)
        );

        await auth.db.from('colleges').update({ fine_status: shouldBeFine }).eq('affl_no', affl);
      }

      const { data, error } = await auth.db
        .from('college_payments')
        .update({
          status: 'rejected',
          notes: reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', paymentId)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, payment: data });
    }

    return NextResponse.json({ error: 'Invalid action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
