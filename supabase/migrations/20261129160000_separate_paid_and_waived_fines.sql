-- Migration: Separate Paid Fines vs Waived Fines in late_registrations
-- Add is_paid, paid_at, and payment_id columns to distinguish actual payments from waivers

ALTER TABLE public.late_registrations
ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL,
ADD COLUMN IF NOT EXISTS payment_id UUID NULL REFERENCES public.college_payments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_late_registrations_is_paid ON public.late_registrations(college_affl_no, is_paid);

-- Update reconcile_college_payment_tx to mark fines as PAID instead of WAIVED
CREATE OR REPLACE FUNCTION public.reconcile_college_payment_tx(
  p_affl_no integer,
  p_amount numeric,
  p_reason text,
  p_rzp_id text,
  p_token text DEFAULT NULL::text,
  p_item_id integer DEFAULT NULL::integer,
  p_event_code text DEFAULT NULL::text,
  p_payer_name text DEFAULT NULL::text,
  p_payer_phone text DEFAULT NULL::text,
  p_payer_email text DEFAULT NULL::text,
  p_raw_payload jsonb DEFAULT NULL::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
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
  -- 1. Lock and fetch college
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

  -- Compute current outstanding unsettled fines (neither waived NOR paid)
  SELECT COALESCE(SUM(fine_amount), 0) INTO v_total_outstanding
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no
    AND is_waived IS FALSE
    AND is_paid IS FALSE;

  v_manual_amount := COALESCE(v_col.manual_fine_amount, 0);
  v_total_outstanding := v_total_outstanding + v_manual_amount;

  -- 2. Determine target event / purpose
  IF LOWER(p_reason) IN ('replace', 'replacement') THEN
    v_cleared_event_id := p_item_id;
    IF v_cleared_event_code IS NULL AND v_cleared_event_id IS NOT NULL THEN
      SELECT item_code INTO v_cleared_event_code
      FROM public.events
      WHERE item_id = v_cleared_event_id;
    END IF;

  ELSIF (LOWER(p_reason) IN ('late', 'super', 'late_fine', 'super_fine') OR p_item_id IS NOT NULL) AND p_item_id IS NOT NULL THEN
    v_cleared_event_id := p_item_id;
    IF v_cleared_event_code IS NULL THEN
      SELECT item_code INTO v_cleared_event_code
      FROM public.events
      WHERE item_id = v_cleared_event_id;
    END IF;

  ELSIF LOWER(p_reason) IN ('all', 'wsf_all') OR (v_total_outstanding > 0 AND p_amount >= v_total_outstanding) THEN
    -- Covers all outstanding late fines
    NULL;

  ELSIF LOWER(p_reason) IN ('admin', 'manual_fine', 'manual') THEN
    UPDATE public.colleges
    SET manual_fine_amount = GREATEST(0, manual_fine_amount - p_amount),
        fine_reason = CASE WHEN manual_fine_amount - p_amount <= 0 THEN NULL ELSE fine_reason END
    WHERE affl_no = p_affl_no;

  ELSE
    SELECT item_id INTO v_cleared_event_id
    FROM public.late_registrations
    WHERE college_affl_no = p_affl_no
      AND is_waived IS FALSE
      AND is_paid IS FALSE
      AND fine_amount = p_amount
    LIMIT 1;

    IF v_cleared_event_id IS NOT NULL THEN
      SELECT item_code INTO v_cleared_event_code
      FROM public.events
      WHERE item_id = v_cleared_event_id;
    END IF;
  END IF;

  -- 3. Record or update college_payments ledger FIRST to get v_inserted_id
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
      WHEN v_cleared_event_id IS NOT NULL THEN 'Paid for Event ' || COALESCE(v_cleared_event_code, v_cleared_event_id::text)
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

  -- 4. Apply PAID state to the target records
  IF LOWER(p_reason) IN ('replace', 'replacement') THEN
    IF v_cleared_event_id IS NOT NULL THEN
      UPDATE public.replacements r
      SET payment_status = 'verified',
          razorpay_payment_id = p_rzp_id,
          fee_amount = p_amount,
          payment_id = v_inserted_id,
          updated_at = now()
      FROM public.registrations reg
      WHERE r.registration_id = reg.id
        AND reg.college_affl_no = p_affl_no
        AND reg.item_id = v_cleared_event_id
        AND r.payment_status = 'unpaid'
        AND r.status = 'Pending';
    ELSE
      UPDATE public.replacements r
      SET payment_status = 'verified',
          razorpay_payment_id = p_rzp_id,
          fee_amount = p_amount,
          payment_id = v_inserted_id,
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

  ELSIF v_cleared_event_id IS NOT NULL THEN
    -- Mark targeted late registration as PAID (not waived)
    UPDATE public.late_registrations
    SET is_paid = true,
        paid_at = now(),
        payment_id = v_inserted_id
    WHERE college_affl_no = p_affl_no
      AND item_id = v_cleared_event_id
      AND is_paid IS FALSE;

  ELSIF LOWER(p_reason) IN ('all', 'wsf_all') OR (v_total_outstanding > 0 AND p_amount >= v_total_outstanding) THEN
    -- Mark all outstanding late registrations as PAID (not waived)
    UPDATE public.late_registrations
    SET is_paid = true,
        paid_at = now(),
        payment_id = v_inserted_id
    WHERE college_affl_no = p_affl_no
      AND is_paid IS FALSE
      AND is_waived IS FALSE;

    UPDATE public.colleges
    SET manual_fine_amount = 0,
        fine_reason = NULL
    WHERE affl_no = p_affl_no;
  END IF;

  -- 5. Re-evaluate college fine_status
  SELECT COUNT(*) INTO v_unwaived_count
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no
    AND is_waived IS FALSE
    AND is_paid IS FALSE;

  SELECT COALESCE(manual_fine_amount, 0) INTO v_manual_amount
  FROM public.colleges
  WHERE affl_no = p_affl_no;

  UPDATE public.colleges
  SET fine_status = (v_unwaived_count > 0 OR v_manual_amount > 0)
  WHERE affl_no = p_affl_no;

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
$function$;
