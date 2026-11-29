-- Migration: Enhance reconcile_college_payment_tx to link replacements automatically
CREATE OR REPLACE FUNCTION public.reconcile_college_payment_tx(
  p_affl_no INT,
  p_amount NUMERIC,
  p_reason TEXT,
  p_rzp_id TEXT,
  p_token TEXT DEFAULT NULL,
  p_item_id INT DEFAULT NULL,
  p_event_code TEXT DEFAULT NULL,
  p_payer_name TEXT DEFAULT NULL,
  p_payer_phone TEXT DEFAULT NULL,
  p_payer_email TEXT DEFAULT NULL,
  p_raw_payload JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_col public.colleges%ROWTYPE;
  v_cleared_event_id INT := NULL;
  v_cleared_event_code TEXT := p_event_code;
  v_inserted_id UUID;
  v_settle_status TEXT := 'verified';
  v_unwaived_count INT := 0;
  v_manual_amount INT := 0;
  v_total_outstanding INT := 0;
BEGIN
  -- Lock & fetch college
  SELECT * INTO v_col
  FROM public.colleges
  WHERE affl_no = p_affl_no
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('College with affiliation #%s not found.', p_affl_no)
    );
  END IF;

  -- Compute current outstanding debts
  SELECT COALESCE(SUM(fine_amount), 0) INTO v_total_outstanding
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no
    AND is_waived IS FALSE;

  v_manual_amount := COALESCE(v_col.manual_fine_amount, 0);
  v_total_outstanding := v_total_outstanding + v_manual_amount;

  -- 1. Replacement Fee Settlement
  IF LOWER(p_reason) IN ('replace', 'replacement') THEN
    v_cleared_event_id := p_item_id;
    -- If event code wasn't passed but item_id was, resolve code
    IF v_cleared_event_code IS NULL AND v_cleared_event_id IS NOT NULL THEN
      SELECT item_code INTO v_cleared_event_code
      FROM public.events
      WHERE item_id = v_cleared_event_id;
    END IF;

    -- Update pending unpaid replacement request for this college & item
    IF v_cleared_event_id IS NOT NULL THEN
      UPDATE public.replacements r
      SET payment_status = 'verified',
          razorpay_payment_id = p_rzp_id,
          fee_amount = p_amount,
          updated_at = now()
      FROM public.registrations reg
      WHERE r.registration_id = reg.id
        AND reg.college_affl_no = p_affl_no
        AND reg.item_id = v_cleared_event_id
        AND r.payment_status = 'unpaid'
        AND r.status = 'Pending';
    ELSE
      -- Target oldest pending unpaid replacement for this college
      UPDATE public.replacements r
      SET payment_status = 'verified',
          razorpay_payment_id = p_rzp_id,
          fee_amount = p_amount,
          updated_at = now()
      WHERE r.id IN (
        SELECT rep.id
        FROM public.replacements rep
        JOIN public.registrations reg ON rep.registration_id = reg.id
        WHERE reg.college_affl_no = p_affl_no
          AND rep.payment_status = 'unpaid'
          AND rep.status = 'Pending'
        ORDER BY rep.created_at ASC
        LIMIT 1
      );
    END IF;

  -- 2. Explicit Single-Event Late Fine Settlement
  ELSIF (LOWER(p_reason) IN ('late', 'super', 'late_fine', 'super_fine') OR p_item_id IS NOT NULL) AND p_item_id IS NOT NULL THEN
    v_cleared_event_id := p_item_id;
    UPDATE public.late_registrations
    SET is_waived = true,
        waived_at = now()
    WHERE college_affl_no = p_affl_no
      AND item_id = p_item_id
      AND is_waived IS FALSE;

    IF v_cleared_event_code IS NULL THEN
      SELECT item_code INTO v_cleared_event_code
      FROM public.events
      WHERE item_id = p_item_id;
    END IF;

  -- 3. Bulk Settlement: "ALL"
  ELSIF LOWER(p_reason) IN ('all', 'wsf_all') OR (v_total_outstanding > 0 AND p_amount >= v_total_outstanding) THEN
    -- Waive all late registrations
    UPDATE public.late_registrations
    SET is_waived = true,
        waived_at = now()
    WHERE college_affl_no = p_affl_no
      AND is_waived IS FALSE;

    -- Zero manual fine
    UPDATE public.colleges
    SET manual_fine_amount = 0,
        fine_reason = NULL
    WHERE affl_no = p_affl_no;

  -- 4. Administrative Manual Fine Settlement
  ELSIF LOWER(p_reason) IN ('admin', 'manual_fine', 'manual') THEN
    UPDATE public.colleges
    SET manual_fine_amount = GREATEST(0, manual_fine_amount - p_amount),
        fine_reason = CASE WHEN manual_fine_amount - p_amount <= 0 THEN NULL ELSE fine_reason END
    WHERE affl_no = p_affl_no;

  -- 5. Otherwise, if amount matches exactly 1 pending late registration event
  ELSE
    SELECT item_id INTO v_cleared_event_id
    FROM public.late_registrations
    WHERE college_affl_no = p_affl_no
      AND is_waived IS FALSE
      AND fine_amount = p_amount
    LIMIT 1;

    IF v_cleared_event_id IS NOT NULL THEN
      UPDATE public.late_registrations
      SET is_waived = true,
          waived_at = now()
      WHERE college_affl_no = p_affl_no
        AND item_id = v_cleared_event_id
        AND is_waived IS FALSE;

      SELECT item_code INTO v_cleared_event_code
      FROM public.events
      WHERE item_id = v_cleared_event_id;
    END IF;
  END IF;

  -- Re-check remaining late registrations & manual fines to update college.fine_status
  SELECT COUNT(*) INTO v_unwaived_count
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no
    AND is_waived IS FALSE;

  SELECT COALESCE(manual_fine_amount, 0) INTO v_manual_amount
  FROM public.colleges
  WHERE affl_no = p_affl_no;

  -- Update fine_status flag
  UPDATE public.colleges
  SET fine_status = (v_unwaived_count > 0 OR v_manual_amount > 0)
  WHERE affl_no = p_affl_no;

  -- Record payment transaction in ledger
  INSERT INTO public.college_payments (
    college_affl_no,
    amount,
    payment_reason,
    payment_method,
    razorpay_payment_id,
    tracking_token,
    item_id,
    event_code,
    payer_name,
    payer_phone,
    payer_email,
    status,
    allocated_to_item_id,
    settled_at,
    notes,
    metadata
  ) VALUES (
    p_affl_no,
    p_amount,
    p_reason,
    'razorpay',
    p_rzp_id,
    p_token,
    v_cleared_event_id,
    v_cleared_event_code,
    p_payer_name,
    p_payer_phone,
    p_payer_email,
    v_settle_status,
    v_cleared_event_id,
    now(),
    CASE
      WHEN LOWER(p_reason) IN ('replace', 'replacement') THEN 'Replacement fee verified (₹' || p_amount::text || ')'
      WHEN v_cleared_event_id IS NOT NULL THEN 'Auto-settled for Event ' || COALESCE(v_cleared_event_code, v_cleared_event_id::text)
      ELSE 'Payment verified via Razorpay'
    END,
    p_raw_payload
  )
  ON CONFLICT (razorpay_payment_id) DO UPDATE
  SET
    status = EXCLUDED.status,
    allocated_to_item_id = COALESCE(college_payments.allocated_to_item_id, EXCLUDED.allocated_to_item_id),
    updated_at = now()
  RETURNING id INTO v_inserted_id;

  -- Link payment_id to replacement record if reason is replacement
  IF LOWER(p_reason) IN ('replace', 'replacement') THEN
    UPDATE public.replacements
    SET payment_id = v_inserted_id
    WHERE razorpay_payment_id = p_rzp_id
      AND payment_id IS NULL;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'payment_id', v_inserted_id,
    'college_affl_no', p_affl_no,
    'amount', p_amount,
    'cleared_event_id', v_cleared_event_id,
    'cleared_event_code', v_cleared_event_code,
    'fine_status_active', (v_unwaived_count > 0 OR v_manual_amount > 0)
  );
END;
$$;
