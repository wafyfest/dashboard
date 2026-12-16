import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import { isValidYouTubeUrl } from '@/lib/utils/youtube';
import { evaluateLinkSubmissionDeadline } from '@/lib/utils/istDate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action as string;

    if (action === 'review_appeal' || action === 'review_replacement') {
      const auth = await requireServerRole(['admin']);
      if (!auth.ok) return auth.response;

      if (action === 'review_appeal') {
        const appealId = String(body?.appealId ?? '').trim();
        const nextStatus = String(body?.status ?? '').trim();
        if (!appealId) return NextResponse.json({ error: 'appealId is required.' }, { status: 400 });
        if (nextStatus !== 'Approved' && nextStatus !== 'Rejected') {
          return NextResponse.json({ error: 'Invalid appeal status. Must be Approved or Rejected.' }, { status: 400 });
        }

        const { data: appealRow, error: fetchErr } = await auth.db
          .from('appeals')
          .select('id, is_paid, is_waived')
          .eq('id', appealId)
          .maybeSingle();

        if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
        if (!appealRow) return NextResponse.json({ error: 'Appeal not found.' }, { status: 404 });

        if (!appealRow.is_paid && !appealRow.is_waived) {
          return NextResponse.json(
            { error: 'Appeal fee (₹500) payment must be verified before approving or rejecting this appeal.' },
            { status: 403 }
          );
        }

        const { error } = await auth.db
          .from('appeals')
          .update({ current_status: nextStatus, admin_remarks: body?.remarks ?? '' })
          .eq('id', appealId);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true });
      }

      const repId = String(body?.repId ?? '').trim();
      if (!repId) return NextResponse.json({ error: 'repId is required.' }, { status: 400 });
      const dbClient = (auth as any).sessionDb || auth.db;
      let reviewErr: any = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const { error } = await dbClient.rpc('review_replacement_tx', {
          p_replacement_id: repId,
          p_status: body?.status,
          p_remarks: body?.remarks ?? null,
        });
        reviewErr = error;
        if (
          reviewErr &&
          attempt === 0 &&
          (reviewErr.message?.includes('fetch failed') ||
            reviewErr.code === 'PGRST000' ||
            reviewErr.code === '57P01')
        ) {
          await new Promise(r => setTimeout(r, 250));
          continue;
        }
        break;
      }
      if (reviewErr) return NextResponse.json({ error: reviewErr.message }, { status: 500 });

      // If replacement was approved, ensure payment_status is marked 'verified'
      // and any matching college_payments record is verified and settled.
      if (body?.status === 'Approved') {
        try {
          const { data: rep } = await dbClient
            .from('replacements')
            .select('*, registration:registrations(college_affl_no, item_id)')
            .eq('id', repId)
            .maybeSingle();

          if (rep) {
            const collegeAffl = Number((rep.registration as any)?.college_affl_no || rep.college_affl_no);
            let paymentRecordId = rep.payment_id;

            // 1. If payment_id is known, mark verified
            if (paymentRecordId) {
              await dbClient
                .from('college_payments')
                .update({
                  status: 'verified',
                  settled_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                  notes: 'Replacement approved & fee verified by admin'
                })
                .eq('id', paymentRecordId);
            } else if (rep.razorpay_payment_id) {
              // 2. Or match via razorpay_payment_id
              const { data: pay } = await dbClient
                .from('college_payments')
                .select('id')
                .eq('razorpay_payment_id', rep.razorpay_payment_id)
                .maybeSingle();

              if (pay) {
                paymentRecordId = pay.id;
                await dbClient
                  .from('college_payments')
                  .update({
                    status: 'verified',
                    settled_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    notes: 'Replacement approved & fee verified by admin'
                  })
                  .eq('id', pay.id);
              }
            }

            // 3. Or match unlinked pending replacement payment for this college
            if (!paymentRecordId && collegeAffl) {
              const { data: pendingRepPay } = await dbClient
                .from('college_payments')
                .select('id')
                .eq('college_affl_no', collegeAffl)
                .eq('payment_reason', 'replacement')
                .eq('status', 'pending')
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

              if (pendingRepPay) {
                paymentRecordId = pendingRepPay.id;
                await dbClient
                  .from('college_payments')
                  .update({
                    status: 'verified',
                    settled_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    notes: 'Replacement approved & fee verified by admin'
                  })
                  .eq('id', pendingRepPay.id);
              }
            }

            // 4. If no payment record existed, create one so financial audit ledger balances
            if (!paymentRecordId && collegeAffl) {
              const { data: newPay } = await dbClient
                .from('college_payments')
                .insert({
                  college_affl_no: collegeAffl,
                  amount: Math.min(100, Number(rep.fee_amount || 100)),
                  payment_reason: 'replacement',
                  payment_method: rep.razorpay_payment_id ? 'razorpay' : 'manual',
                  razorpay_payment_id: rep.razorpay_payment_id || null,
                  receipt_url: rep.receipt_url || null,
                  status: 'verified',
                  item_id: (rep.registration as any)?.item_id || null,
                  settled_at: new Date().toISOString(),
                  notes: `Replacement approved & fee verified by admin (request #${repId})`
                })
                .select('id')
                .maybeSingle();

              if (newPay?.id) {
                paymentRecordId = newPay.id;
              }
            }

            // Ensure public.replacements is updated
            await dbClient
              .from('replacements')
              .update({
                payment_status: 'verified',
                payment_id: paymentRecordId || rep.payment_id,
                fee_amount: Math.min(100, Number(rep.fee_amount || 100)),
                updated_at: new Date().toISOString()
              })
              .eq('id', repId);
          }
        } catch (postErr) {
          console.warn('Notice: Error verifying replacement payment post-tx:', postErr);
        }
      }

      return NextResponse.json({ success: true });
    }

    const auth = await requireServerRole(['admin', 'convenor', 'college']);
    if (!auth.ok) return auth.response;

    if (action === 'submit_appeal') {
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return NextResponse.json({ error: 'Invalid request body: Expected JSON object.' }, { status: 400 });
      }

      const payload = body.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return NextResponse.json({ error: 'Invalid appeal payload: Expected JSON object.' }, { status: 400 });
      }

      // Enforce college affiliation from authenticated server context for college users
      let targetAffl = Number(payload.college_affl_no);
      if (auth.role === 'college') {
        if (auth.collegeAfflNo === null || Number.isNaN(Number(auth.collegeAfflNo))) {
          return NextResponse.json({ error: 'Forbidden: College affiliation context missing.' }, { status: 403 });
        }
        targetAffl = Number(auth.collegeAfflNo);
      } else if (auth.role === 'admin') {
        if (Number.isNaN(targetAffl) || !Number.isInteger(targetAffl) || targetAffl <= 0) {
          return NextResponse.json({ error: 'Invalid target college affiliation number.' }, { status: 400 });
        }
      } else {
        return NextResponse.json({ error: 'Forbidden: Unauthorized role.' }, { status: 403 });
      }

      if (auth.role === 'college') {
        const { data: festSettings, error: settingsErr } = await auth.db
          .from('fest_settings')
          .select('appeal_locked')
          .limit(1)
          .maybeSingle();

        if (settingsErr) {
          return NextResponse.json({ error: 'Failed to verify appeal application lock status.' }, { status: 500 });
        }

        if (festSettings?.appeal_locked) {
          return NextResponse.json(
            { error: 'Appeal applications are currently locked by the Fest Directorate. New appeals can only be submitted after unlocking.' },
            { status: 403 }
          );
        }
      }

      // Validate mandatory fields
      const reason = typeof payload.reason_for_appeal === 'string' ? payload.reason_for_appeal.trim() : '';
      const rawTxNo = typeof payload.transaction_number === 'string' ? payload.transaction_number.trim() : '';
      const txNo = (rawTxNo || 'PENDING-PAYMENT').slice(0, 100);
      const tmName = typeof payload.team_manager_name === 'string' ? payload.team_manager_name.trim() : '';
      const mobile = typeof payload.mobile_number === 'string' ? payload.mobile_number.trim() : '';
      const phase = typeof payload.phase === 'string' ? payload.phase.trim() : '';

      if (!reason || reason.length > 2000) {
        return NextResponse.json({ error: 'Reason for appeal is required (max 2000 characters).' }, { status: 400 });
      }
      if (!tmName || tmName.length > 200) {
        return NextResponse.json({ error: 'Team manager name is required (max 200 characters).' }, { status: 400 });
      }
      if (!mobile || !/^\+?[0-9\s\-]{7,20}$/.test(mobile)) {
        return NextResponse.json({ error: 'Valid contact mobile number is required.' }, { status: 400 });
      }
      if (!phase || phase.length > 50) {
        return NextResponse.json({ error: 'Phase is required.' }, { status: 400 });
      }

      // Strict boolean acknowledgment check (rejects strings 'true', numbers, null)
      if (payload.acknowledgment !== true) {
        return NextResponse.json({ error: 'Acknowledgment must be explicitly accepted (boolean true).' }, { status: 400 });
      }

      // Validate optional numeric item_id
      const itemId = payload.item_id !== undefined && payload.item_id !== null ? Number(payload.item_id) : null;
      if (itemId !== null && (!Number.isInteger(itemId) || itemId <= 0)) {
        return NextResponse.json({ error: 'Invalid event item_id.' }, { status: 400 });
      }

      const chestNo = typeof payload.chest_no === 'string' ? payload.chest_no.trim().slice(0, 50) : null;
      const codeLetter = typeof payload.code_letter === 'string' ? payload.code_letter.trim().slice(0, 2) : null;
      const appealDesc = typeof payload.appeal_description === 'string' ? payload.appeal_description.trim().slice(0, 5000) : null;

      // Validate receipt ownership and expected private storage object path
      let feeReceiptUrl: string | null = null;
      if (payload.fee_receipt_url) {
        if (typeof payload.fee_receipt_url !== 'string') {
          return NextResponse.json({ error: 'Invalid fee_receipt_url format.' }, { status: 400 });
        }
        const cleanUrl = payload.fee_receipt_url.trim();
        const expectedPrefix = `${targetAffl}/`;
        const containsExpectedFolder = cleanUrl.includes(`/fest-receipts/${expectedPrefix}`) || cleanUrl.startsWith(expectedPrefix);
        if (!containsExpectedFolder && cleanUrl.startsWith('http')) {
          return NextResponse.json(
            { error: `Invalid fee receipt path: Receipt must reside in college ${targetAffl} private folder.` },
            { status: 403 }
          );
        }
        feeReceiptUrl = cleanUrl.slice(0, 1000);
      }

      // Verify registration relationship if chest_no and item_id are provided
      if (itemId !== null && chestNo !== null) {
        const { data: regMatch } = await auth.db
          .from('registrations')
          .select('id')
          .eq('item_id', itemId)
          .eq('college_affl_no', targetAffl)
          .eq('chest_no', chestNo)
          .maybeSingle();

        if (!regMatch) {
          return NextResponse.json(
            { error: `Registration record for event ${itemId} and participant ${chestNo} not found for your college.` },
            { status: 404 }
          );
        }
      }

      // Enforce server-side whitelist: Forces 'Pending' status, ₹500 fee, and unpaid state
      const cleanAppeal = {
        college_affl_no: targetAffl,
        phase,
        item_id: itemId,
        chest_no: chestNo,
        code_letter: codeLetter,
        appeal_description: appealDesc,
        reason_for_appeal: reason,
        transaction_number: txNo,
        fee_receipt_url: feeReceiptUrl,
        team_manager_name: tmName,
        mobile_number: mobile,
        acknowledgment: true,
        fee_amount: 500,
        is_paid: false,
        is_waived: false,
        current_status: 'Pending', // Enforced server-side
        admin_remarks: null        // Enforced server-side
      };

      const { data: insertedAppeal, error: insertError } = await auth.db
        .from('appeals')
        .insert(cleanAppeal)
        .select('id, college_affl_no, item_id, phase, fee_amount, is_paid, is_waived, current_status, created_at')
        .single();

      if (insertError) {
        console.error('[API /api/submissions] Appeal insertion error:', insertError.message);
        return NextResponse.json({ error: 'Failed to record appeal. Please try again.' }, { status: 500 });
      }

      await auth.db
        .from('colleges')
        .update({ fine_status: true })
        .eq('affl_no', targetAffl);

      return NextResponse.json({
        success: true,
        appeal: insertedAppeal
      });
    }

    if (action === 'submit_replacement') {
      const payload = body?.payload;
      if (!payload || typeof payload !== 'object') {
        return NextResponse.json({ error: 'Invalid replacement payload.' }, { status: 400 });
      }

      let targetItem: any = null;

      if (auth.role === 'college') {
        if (auth.collegeAfflNo === null) {
          return NextResponse.json({ error: 'Forbidden: college affiliation not found.' }, { status: 403 });
        }
        const origId = String(payload.original_student_id ?? '').trim();
        const repId = String(payload.replacement_student_id ?? '').trim();
        const reason = String(payload.reason ?? '').trim();
        if (!origId || !repId) {
          return NextResponse.json({ error: 'Original and replacement student IDs are required.' }, { status: 400 });
        }
        if (origId === repId) {
          return NextResponse.json({ error: 'Original and replacement student cannot be the same.' }, { status: 400 });
        }
        if (!reason) {
          return NextResponse.json({ error: 'Reason for substitution is mandatory.' }, { status: 400 });
        }
        const { data: studentRows } = await auth.db
          .from('students')
          .select('id, college_affl_no')
          .in('id', [origId, repId]);
        const ownsBoth =
          Array.isArray(studentRows) &&
          studentRows.length === 2 &&
          studentRows.every((s: { college_affl_no: number }) => Number(s.college_affl_no) === Number(auth.collegeAfflNo));
        if (!ownsBoth) {
          return NextResponse.json(
            { error: 'Forbidden: replacement students must belong to your own college.' },
            { status: 403 }
          );
        }
        if (payload.registration_id) {
          const { data: regRow, error: regErr } = await auth.db
            .from('registrations')
            .select('college_affl_no, item_id')
            .eq('id', payload.registration_id)
            .maybeSingle();
          if (regErr || !regRow || Number(regRow.college_affl_no) !== Number(auth.collegeAfflNo)) {
            return NextResponse.json(
              { error: 'Forbidden: registration does not belong to your college.' },
              { status: 403 }
            );
          }
          if (regRow.item_id) {
            const { data: eventRow } = await auth.db
              .from('events')
              .select('item_id, item_code, name_eng, mode, is_submission, is_screening, category, phase')
              .eq('item_id', regRow.item_id)
              .maybeSingle();
            targetItem = eventRow || null;
          }
        }
      }

      // Fetch fest settings for replacement fee and mode locks
      const { data: festSettings } = await auth.db
        .from('fest_settings')
        .select('replacement_fee, replacement_locked, replacement_locked_onstage, replacement_locked_offstage, replacement_locked_submission, replacement_locked_screening, replacement_locked_general, replacement_locked_special')
        .limit(1)
        .maybeSingle();

      const globalLocked = Boolean(festSettings?.replacement_locked);
      if (globalLocked && auth.role === 'college') {
        return NextResponse.json({
          error: 'Emergency participant replacements are currently locked by the Fest Directorate.'
        }, { status: 403 });
      }

      // Check event mode and category locks
      if (auth.role === 'college' && targetItem) {
        const itmMode = (targetItem.mode || '').toLowerCase().trim();
        const itemCode = (targetItem.item_code || '').toUpperCase().trim();
        const cat = (targetItem.category || '').toUpperCase().trim();
        const phase = (targetItem.phase || '').toUpperCase().trim();

        const isSpecial = itemCode.startsWith('SE') || cat === 'D' || phase.includes('SPECIAL');
        const isScreening = Boolean(targetItem.is_screening) || itmMode === 'screening';
        const isSub = Boolean(targetItem.is_submission) || itmMode === 'submission' || itmMode === 'prefest';
        const isGeneral = cat === 'GENERAL' || phase.includes('GENERAL');
        const isOnStage = itmMode === 'onstage' || itmMode === 'on_stage' || itmMode === 'on stage';

        if (isSpecial && festSettings?.replacement_locked_special) {
          return NextResponse.json({
            error: 'Replacements for Special Program events are currently locked by the Fest Directorate.'
          }, { status: 403 });
        }
        if (isScreening && festSettings?.replacement_locked_screening) {
          return NextResponse.json({
            error: 'Replacements for Screening events are currently locked by the Fest Directorate.'
          }, { status: 403 });
        }
        if (isSub && festSettings?.replacement_locked_submission) {
          return NextResponse.json({
            error: 'Replacements for Submission / Pre-Fest events are currently locked by the Fest Directorate.'
          }, { status: 403 });
        }
        if (isGeneral && festSettings?.replacement_locked_general) {
          return NextResponse.json({
            error: 'Replacements for General Category events are currently locked by the Fest Directorate.'
          }, { status: 403 });
        }
        if (isOnStage && festSettings?.replacement_locked_onstage) {
          return NextResponse.json({
            error: 'Replacements for On-Stage events are currently locked by the Fest Directorate.'
          }, { status: 403 });
        }
        if (!isOnStage && !isSub && !isScreening && festSettings?.replacement_locked_offstage) {
          return NextResponse.json({
            error: 'Replacements for Off-Stage events are currently locked by the Fest Directorate.'
          }, { status: 403 });
        }
      }

      const configuredFee = typeof festSettings?.replacement_fee === 'number'
        ? Number(festSettings.replacement_fee)
        : 100;

      // Verify fee payment if configuredFee > 0 and user is college
      let paymentRecord: any = null;
      if (auth.role === 'college' && configuredFee > 0) {
        const paymentId = payload.payment_id ? String(payload.payment_id).trim() : null;
        const rzpId = payload.razorpay_payment_id ? String(payload.razorpay_payment_id).trim() : null;

        if (!paymentId && !rzpId) {
          return NextResponse.json({
            error: `Pre-requisite fee of ₹${configuredFee} must be paid and verified before submitting a participant replacement.`
          }, { status: 400 });
        }

        let payQuery = auth.db.from('college_payments').select('*');
        if (paymentId) {
          payQuery = payQuery.eq('id', paymentId);
        } else {
          payQuery = payQuery.eq('razorpay_payment_id', rzpId);
        }

        const { data: matchedPayment, error: payErr } = await payQuery.maybeSingle();

        if (payErr || !matchedPayment) {
          return NextResponse.json({
            error: `No payment record found matching the submitted reference. Please complete the ₹${configuredFee} payment first.`
          }, { status: 400 });
        }

        if (Number(matchedPayment.college_affl_no) !== Number(auth.collegeAfflNo)) {
          return NextResponse.json({
            error: 'Payment does not belong to your institution.'
          }, { status: 403 });
        }

        if (matchedPayment.status === 'rejected') {
          return NextResponse.json({
            error: 'This payment record was rejected by the Fest Committee. Please submit a valid fee payment.'
          }, { status: 400 });
        }

        if (Number(matchedPayment.amount) < configuredFee) {
          return NextResponse.json({
            error: `Payment amount of ₹${matchedPayment.amount} is insufficient. Replacement fee is ₹${configuredFee}.`
          }, { status: 400 });
        }

        // Check if this payment was already consumed by an existing replacement
        const { data: existingUsed } = await auth.db
          .from('replacements')
          .select('id')
          .eq('payment_id', matchedPayment.id)
          .maybeSingle();

        if (existingUsed) {
          return NextResponse.json({
            error: 'This payment reference has already been used for another replacement request.'
          }, { status: 400 });
        }

        paymentRecord = matchedPayment;
      }

      const cleanReplacement = {
        registration_id: payload.registration_id ?? null,
        original_student_id: payload.original_student_id,
        replacement_student_id: payload.replacement_student_id,
        reason: payload.reason,
        status: 'Pending',
        fee_amount: configuredFee,
        payment_id: paymentRecord?.id || payload.payment_id || null,
        razorpay_payment_id: paymentRecord?.razorpay_payment_id || payload.razorpay_payment_id || null,
        receipt_url: paymentRecord?.receipt_url || payload.receipt_url || null,
        payment_status: configuredFee === 0 ? 'verified' : (paymentRecord ? (paymentRecord.status === 'verified' ? 'verified' : 'unpaid') : (auth.role === 'admin' ? 'waived' : 'unpaid')),
      };

      const { data, error } = await auth.db
        .from('replacements')
        .insert(cleanReplacement)
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      // Update payment record with replacement note
      if (paymentRecord) {
        await auth.db.from('college_payments').update({
          payment_reason: 'replacement',
          item_id: targetItem?.item_id || paymentRecord.item_id,
          event_code: targetItem?.item_code || paymentRecord.event_code,
          notes: paymentRecord.status === 'verified'
            ? `Replacement fee verified (₹${configuredFee})`
            : 'Replacement fee payment attached (awaiting verification)',
        }).eq('id', paymentRecord.id);
      }

      return NextResponse.json({ success: true, data });
    }

    if (action === 'pay_replacement') {
      const repId = String(body?.replacementId ?? '').trim();
      const rzpPaymentId = String(body?.razorpayPaymentId ?? '').trim();
      const receiptUrl = body?.receiptUrl ? String(body.receiptUrl).trim() : null;
      if (!repId || !rzpPaymentId) {
        return NextResponse.json({ error: 'replacementId and razorpayPaymentId are required.' }, { status: 400 });
      }

      // Fetch the replacement
      const { data: rep, error: repErr } = await auth.db
        .from('replacements')
        .select('*, registration:registrations(college_affl_no, item_id)')
        .eq('id', repId)
        .maybeSingle();

      if (repErr || !rep) {
        return NextResponse.json({ error: 'Replacement request not found.' }, { status: 404 });
      }

      const collegeAffl = Number((rep.registration as any)?.college_affl_no || auth.collegeAfflNo);
      if (auth.role === 'college' && Number(auth.collegeAfflNo) !== collegeAffl) {
        return NextResponse.json({ error: 'Unauthorized: replacement does not belong to your institution.' }, { status: 403 });
      }

      // Check if payment already exists in college_payments
      let paymentRecord = null;
      const { data: pay } = await auth.db
        .from('college_payments')
        .select('*')
        .eq('razorpay_payment_id', rzpPaymentId)
        .maybeSingle();

      if (pay) {
        paymentRecord = pay;
        await auth.db.from('college_payments').update({
          status: 'verified',
          settled_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          payment_reason: 'replacement',
          receipt_url: receiptUrl || pay.receipt_url || null,
          notes: `Replacement fee payment verified for replacement request #${repId}`,
        }).eq('id', pay.id);
      } else {
        const { data: newPay, error: newPayErr } = await auth.db
          .from('college_payments')
          .insert({
            college_affl_no: collegeAffl,
            amount: Math.min(100, Number(rep.fee_amount || 100)),
            payment_reason: 'replacement',
            payment_method: 'razorpay',
            razorpay_payment_id: rzpPaymentId,
            receipt_url: receiptUrl,
            status: 'verified',
            settled_at: new Date().toISOString(),
            item_id: (rep.registration as any)?.item_id || null,
            notes: `Replacement fee payment verified for replacement request #${repId}`,
          })
          .select()
          .single();

        if (!newPayErr && newPay) {
          paymentRecord = newPay;
        }
      }

      // Update replacement row to verified
      const { data: updatedRep, error: updateErr } = await auth.db
        .from('replacements')
        .update({
          payment_status: 'verified',
          payment_id: paymentRecord?.id || null,
          razorpay_payment_id: rzpPaymentId,
          receipt_url: receiptUrl || rep.receipt_url || null,
          fee_amount: Math.min(100, Number(paymentRecord?.amount || rep.fee_amount || 100)),
          updated_at: new Date().toISOString(),
        })
        .eq('id', repId)
        .select()
        .single();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, data: updatedRep });
    }

    if (action === 'waive_replacement_fee') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can waive replacement fees.' }, { status: 403 });
      }
      const repId = String(body?.replacementId ?? '').trim();
      if (!repId) return NextResponse.json({ error: 'replacementId is required.' }, { status: 400 });

      const { data, error } = await auth.db
        .from('replacements')
        .update({
          payment_status: 'waived',
          fee_amount: 0,
          updated_at: new Date().toISOString(),
        })
        .eq('id', repId)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, data });
    }

    if (action === 'edit_replacement') {
      if (auth.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden: only executive admin can edit replacements.' }, { status: 403 });
      }
      const payload = body?.payload;
      if (!payload || typeof payload !== 'object') {
        return NextResponse.json({ error: 'Invalid edit payload.' }, { status: 400 });
      }

      const {
        replacementId,
        paymentId,
        itemId,
        eventCode,
        collegeAfflNo,
        originalStudentId,
        replacementStudentId,
        reason,
        status,
        paymentStatus,
        feeAmount,
      } = payload;

      const cleanReason = String(reason || '').trim();
      const numAffl = Number(collegeAfflNo);
      const numItem = itemId ? Number(itemId) : undefined;

      const isDirectPayment = String(replacementId || '').startsWith('pay-') || Boolean(paymentId && (!replacementId || String(replacementId).startsWith('pay-')));
      const cleanPayId = isDirectPayment
        ? (paymentId || String(replacementId).replace(/^pay-/, ''))
        : paymentId;

      if (isDirectPayment && cleanPayId) {
        const payUpdates: any = {
          notes: cleanReason || 'Replacement fee updated by admin',
          status: paymentStatus === 'verified' ? 'verified' : (paymentStatus === 'waived' ? 'verified' : 'pending'),
          updated_at: new Date().toISOString(),
        };
        if (numItem) {
          payUpdates.item_id = numItem;
          payUpdates.allocated_to_item_id = numItem;
        }
        if (eventCode) {
          payUpdates.event_code = eventCode;
        }

        await auth.db.from('college_payments').update(payUpdates).eq('id', cleanPayId);

        // If candidates are assigned, create/approve formal replacement
        if (originalStudentId && replacementStudentId) {
          const { data: regRow } = await auth.db
            .from('registrations')
            .select('id')
            .eq('college_affl_no', numAffl)
            .eq('item_id', numItem)
            .maybeSingle();

          const regId = regRow?.id || null;

          const { data: newRep, error: insErr } = await auth.db
            .from('replacements')
            .insert({
              registration_id: regId,
              original_student_id: originalStudentId,
              replacement_student_id: replacementStudentId,
              reason: cleanReason || 'Participant substitution approved by Admin',
              status: status || 'Approved',
              fee_amount: feeAmount !== undefined ? Number(feeAmount) : 100,
              payment_id: cleanPayId,
              payment_status: paymentStatus || 'verified',
            })
            .select()
            .single();

          if (insErr) {
            return NextResponse.json({ error: insErr.message }, { status: 500 });
          }

          if (status === 'Approved' && regId) {
            await auth.db.rpc('review_replacement_tx', {
              p_replacement_id: newRep.id,
              p_status: 'Approved',
              p_remarks: cleanReason || 'Approved via Admin Edit'
            });
          }

          return NextResponse.json({ success: true, replacement: newRep });
        }

        return NextResponse.json({ success: true });
      }

      if (replacementId) {
        const { data: currentRep } = await auth.db
          .from('replacements')
          .select('*, registration:registrations(college_affl_no, item_id)')
          .eq('id', replacementId)
          .maybeSingle();

        if (!currentRep) {
          return NextResponse.json({ error: 'Replacement request not found.' }, { status: 404 });
        }

        let targetRegId = currentRep.registration_id;
        if (numItem && numItem !== Number(currentRep.registration?.item_id)) {
          const affl = numAffl || Number(currentRep.registration?.college_affl_no);
          const { data: newReg } = await auth.db
            .from('registrations')
            .select('id')
            .eq('college_affl_no', affl)
            .eq('item_id', numItem)
            .maybeSingle();
          if (newReg) {
            targetRegId = newReg.id;
          }
        }

        const repUpdates: any = {
          reason: cleanReason || currentRep.reason,
          fee_amount: feeAmount !== undefined ? Number(feeAmount) : (currentRep.fee_amount || 100),
          payment_status: paymentStatus || currentRep.payment_status || 'verified',
          updated_at: new Date().toISOString(),
        };
        if (targetRegId) repUpdates.registration_id = targetRegId;
        if (originalStudentId) repUpdates.original_student_id = originalStudentId;
        if (replacementStudentId) repUpdates.replacement_student_id = replacementStudentId;

        if (
          status === 'Approved' &&
          (currentRep.status !== 'Approved' ||
            (replacementStudentId && replacementStudentId !== currentRep.replacement_student_id) ||
            (targetRegId && targetRegId !== currentRep.registration_id))
        ) {
          await auth.db.from('replacements').update(repUpdates).eq('id', replacementId);

          const { error: rpcErr } = await auth.db.rpc('review_replacement_tx', {
            p_replacement_id: replacementId,
            p_status: 'Approved',
            p_remarks: cleanReason || 'Approved via Admin Edit'
          });
          if (rpcErr) {
            return NextResponse.json({ error: rpcErr.message }, { status: 500 });
          }
        } else if (status === 'Rejected') {
          repUpdates.status = 'Rejected';
          await auth.db.from('replacements').update(repUpdates).eq('id', replacementId);
        } else {
          if (status) repUpdates.status = status;
          await auth.db.from('replacements').update(repUpdates).eq('id', replacementId);
        }

        const linkedPayId = currentRep.payment_id || cleanPayId;
        if (linkedPayId) {
          const payPatch: any = {
            notes: cleanReason || 'Replacement updated by admin',
            status: (paymentStatus === 'verified' || status === 'Approved') ? 'verified' : (paymentStatus === 'waived' ? 'verified' : 'pending'),
            updated_at: new Date().toISOString(),
          };
          if (numItem) payPatch.item_id = numItem;
          if (eventCode) payPatch.event_code = eventCode;
          await auth.db.from('college_payments').update(payPatch).eq('id', linkedPayId);
        }

        return NextResponse.json({ success: true });
      }

      return NextResponse.json({ error: 'Missing replacement identifier.' }, { status: 400 });
    }

    if (action === 'upsert_entry_link') {
      const collegeAfflNo = Number(body?.collegeAfflNo);
      const itemId = Number(body?.itemId);
      const chestNo = String(body?.chestNo ?? '').trim();
      const status = String(body?.status ?? 'pending');
      const fileUrl = String(body?.fileUrl ?? '').trim();
      const nowIso = String(body?.nowIso || new Date().toISOString());
      const isGroupEvent = Boolean(body?.isGroupEvent);

      if (!collegeAfflNo || Number.isNaN(collegeAfflNo) || !itemId || Number.isNaN(itemId) || !chestNo || !fileUrl) {
        return NextResponse.json({ error: 'Invalid submission link payload.' }, { status: 400 });
      }

      if (
        auth.role === 'college' &&
        (auth.collegeAfflNo === null || Number(auth.collegeAfflNo) !== collegeAfflNo)
      ) {
        return NextResponse.json(
          { error: 'Forbidden: you can only submit links for your own college.' },
          { status: 403 }
        );
      }

      // Check link submission timeline and event lock guards if not admin
      if (auth.role !== 'admin') {
        const { data: itmRow } = await auth.db
          .from('events')
          .select('mode, is_screening, is_submission, is_link_locked, item_code')
          .eq('item_id', itemId)
          .maybeSingle();

        // 0. Verify Dedicated Link Lock Status (Completely decoupled from event registration locks)
        const { data: entryLock } = await auth.db
          .from('entry_locks')
          .select('is_link_open')
          .eq('item_id', itemId)
          .eq('college_affl_no', collegeAfflNo)
          .maybeSingle();

        // If college has an explicit link lockout override
        if (entryLock && entryLock.is_link_open === false) {
          return NextResponse.json({
            error: `Link submission is locked: Event ${itmRow?.item_code || itemId} link submission is locked for your college.`
          }, { status: 403 });
        }

        // If event link is locked globally and this college doesn't have an explicit unlock override (is_link_open = true)
        const isExplicitlyUnlocked = entryLock?.is_link_open === true;
        if (itmRow && itmRow.is_link_locked && !isExplicitlyUnlocked) {
          return NextResponse.json({
            error: `Link submission is locked: Event ${itmRow.item_code || itemId} link submission is locked by administration.`
          }, { status: 403 });
        }

        if (itmRow && !isExplicitlyUnlocked) {
          const isScreening = Boolean(itmRow.is_screening || (itmRow.mode || '').toLowerCase() === 'screening');
          const isSubmission = Boolean(itmRow.is_submission || (itmRow.mode || '').toLowerCase() === 'submission');
          if (isScreening || isSubmission) {
            const eventKind = isScreening ? 'screening' : 'submission';
            const { data: dlSetting } = await auth.db
              .from('event_deadline_settings')
              .select('*')
              .eq('event_kind', eventKind)
              .maybeSingle();

            if (dlSetting) {
              const linkEval = evaluateLinkSubmissionDeadline(dlSetting);
              if (!linkEval.canSubmitLink) {
                return NextResponse.json(
                  { error: `Link submission is restricted during this phase: ${linkEval.label} (${linkEval.timeRemainingText}).` },
                  { status: 403 }
                );
              }
            }
          }
        }
      }

      let { data, error } = await auth.db
        .from('submission_entries')
        .upsert(
          {
            college_affl_no: collegeAfflNo,
            chest_no: chestNo,
            item_id: itemId,
            status,
            file_url: fileUrl,
            submitted_at: nowIso,
          },
          { onConflict: 'item_id,chest_no' }
        )
        .select()
        .single();

      if (error && (error.code === '42P10' || /no unique or exclusion constraint/i.test(error.message))) {
        const { data: existingRow, error: lookupErr } = await auth.db
          .from('submission_entries')
          .select('id')
          .eq('item_id', itemId)
          .eq('chest_no', chestNo)
          .maybeSingle();

        if (lookupErr) {
          error = lookupErr;
          data = null;
        } else if (existingRow?.id) {
          const updateRes = await auth.db
            .from('submission_entries')
            .update({
              college_affl_no: collegeAfflNo,
              status,
              file_url: fileUrl,
              submitted_at: nowIso,
            })
            .eq('id', existingRow.id)
            .select()
            .single();
          data = updateRes.data;
          error = updateRes.error;
        } else {
          const insertRes = await auth.db
            .from('submission_entries')
            .insert({
              college_affl_no: collegeAfflNo,
              chest_no: chestNo,
              item_id: itemId,
              status,
              file_url: fileUrl,
              submitted_at: nowIso,
            })
            .select()
            .single();
          data = insertRes.data;
          error = insertRes.error;
        }
      }

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      if (data && isGroupEvent) {
        await auth.db
          .from('submission_entries')
          .delete()
          .eq('item_id', itemId)
          .eq('college_affl_no', collegeAfflNo)
          .neq('chest_no', data.chest_no);
      }

      // Keep prefest_submissions in sync if video URL is a valid YouTube link
      if (isValidYouTubeUrl(fileUrl)) {
        try {
          const { data: pfEvent } = await auth.db
            .from('events')
            .select('id, is_screening, is_submission, mode')
            .eq('item_id', itemId)
            .maybeSingle();

          if (
            pfEvent &&
            (pfEvent.is_screening ||
              pfEvent.is_submission ||
              (pfEvent as any).mode === 'screening' ||
              (pfEvent as any).mode === 'submission')
          ) {
            const { data: pfReg } = await auth.db
              .from('prefest_registrations')
              .select('id, college_id')
              .eq('college_affl_no', collegeAfflNo)
              .eq('event_id', pfEvent.id)
              .maybeSingle();

            if (pfReg?.id) {
              await auth.db.from('prefest_submissions').upsert(
                {
                  registration_id: pfReg.id,
                  college_id: pfReg.college_id,
                  college_affl_no: collegeAfflNo,
                  event_id: pfEvent.id,
                  youtube_url: fileUrl,
                  submission_status: status === 'fine' ? 'fine' : status === 'late' ? 'late' : 'submitted',
                  submitted_at: nowIso,
                  updated_at: new Date().toISOString()
                },
                { onConflict: 'registration_id' }
              );
            }
          }
        } catch (pfErr) {
          console.warn('Notice: prefest_submissions mirror sync deferred:', pfErr);
        }
      }

      return NextResponse.json({ success: true, data });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
