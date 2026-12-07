-- ====================================================================
-- Migration: Appeal Fee (₹500 per appeal) & Payment Reconciliation
-- Description:
-- 1. Adds fixed ₹500 fee, payment, and waiver columns to public.appeals
--    (kept completely separate from late_registrations).
-- 2. Adds appeal_id (and ensures metadata exists) on public.college_payments.
-- 3. Updates get_college_net_fine(), reconcile_college_payment_tx(),
--    and sync_all_late_registrations() to include unpaid appeals in
--    college fine_status and support both per-appeal and bulk ('ALL')
--    payment reconciliation.
-- ====================================================================

BEGIN;

-- 1. Extend public.appeals with fee & payment tracking columns
ALTER TABLE public.appeals
  ADD COLUMN IF NOT EXISTS fee_amount INT NOT NULL DEFAULT 500,
  ADD COLUMN IF NOT EXISTS is_paid BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS payment_id UUID NULL REFERENCES public.college_payments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_waived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS waived_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS waived_by UUID NULL;

UPDATE public.appeals
SET fee_amount = 500
WHERE fee_amount IS NULL OR fee_amount <= 0;

CREATE INDEX IF NOT EXISTS idx_appeals_payment_status
  ON public.appeals(college_affl_no, is_paid, is_waived);

CREATE INDEX IF NOT EXISTS idx_appeals_payment_id
  ON public.appeals(payment_id);

-- 2. Link college_payments optionally to a specific appeal
ALTER TABLE public.college_payments
  ADD COLUMN IF NOT EXISTS appeal_id UUID NULL REFERENCES public.appeals(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS metadata JSONB;

CREATE INDEX IF NOT EXISTS idx_college_payments_appeal_id
  ON public.college_payments(appeal_id);

-- 3. Update get_college_net_fine() to include unpaid/unwaived appeals
CREATE OR REPLACE FUNCTION public.get_college_net_fine(p_affl_no INT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_late_fines INT := 0;
  v_appeal_fines INT := 0;
  v_manual_fine INT := 0;
BEGIN
  SELECT COALESCE(SUM(fine_amount), 0) INTO v_late_fines
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no
    AND COALESCE(is_waived, false) = false
    AND COALESCE(is_paid, false) = false;

  SELECT COALESCE(SUM(COALESCE(fee_amount, 500)), 0) INTO v_appeal_fines
  FROM public.appeals
  WHERE college_affl_no = p_affl_no
    AND COALESCE(is_waived, false) = false
    AND COALESCE(is_paid, false) = false;

  SELECT COALESCE(manual_fine_amount, 0) INTO v_manual_fine
  FROM public.colleges
  WHERE affl_no = p_affl_no;

  RETURN v_late_fines + v_appeal_fines + v_manual_fine;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_college_net_fine(INT) TO authenticated, service_role, anon;

-- 4. Update reconcile_college_payment_tx() to reconcile 'appeal' and 'all' payments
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
  v_appeal_id UUID := NULL;
  v_raw_appeal_id TEXT := NULL;
  v_inserted_id UUID;
  v_settle_status TEXT := 'verified';
  v_unsettled_late_count INT := 0;
  v_unsettled_appeal_count INT := 0;
  v_manual_amount INT := 0;
  v_late_outstanding INT := 0;
  v_appeal_outstanding INT := 0;
  v_total_outstanding INT := 0;
  v_appeal_slots INT := 1;
  v_settled_appeal_ids UUID[];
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

  -- Extract optional appealId from payload JSON
  IF p_raw_payload IS NOT NULL THEN
    v_raw_appeal_id := NULLIF(TRIM(COALESCE(p_raw_payload->>'appealId', p_raw_payload->>'appeal_id', '')), '');
    IF v_raw_appeal_id IS NOT NULL AND v_raw_appeal_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      v_appeal_id := v_raw_appeal_id::UUID;
    END IF;
  END IF;

  -- Compute current outstanding unsettled dues (late_registrations + appeals + manual_fine_amount)
  SELECT COALESCE(SUM(fine_amount), 0) INTO v_late_outstanding
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no
    AND COALESCE(is_waived, false) = false
    AND COALESCE(is_paid, false) = false;

  SELECT COALESCE(SUM(COALESCE(fee_amount, 500)), 0) INTO v_appeal_outstanding
  FROM public.appeals
  WHERE college_affl_no = p_affl_no
    AND COALESCE(is_waived, false) = false
    AND COALESCE(is_paid, false) = false;

  v_manual_amount := COALESCE(v_col.manual_fine_amount, 0);
  v_total_outstanding := v_late_outstanding + v_appeal_outstanding + v_manual_amount;

  -- 2. Determine target event / purpose
  IF LOWER(p_reason) IN ('replace', 'replacement') THEN
    v_cleared_event_id := p_item_id;
    IF v_cleared_event_code IS NULL AND v_cleared_event_id IS NOT NULL THEN
      SELECT item_code INTO v_cleared_event_code
      FROM public.events
      WHERE item_id = v_cleared_event_id;
    END IF;

  ELSIF LOWER(p_reason) = 'appeal' THEN
    v_cleared_event_id := p_item_id;
    IF v_cleared_event_id IS NULL AND v_appeal_id IS NOT NULL THEN
      SELECT item_id INTO v_cleared_event_id
      FROM public.appeals
      WHERE id = v_appeal_id AND college_affl_no = p_affl_no;
    END IF;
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
    -- Covers all outstanding late fines, appeal fees, and manual fines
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
      AND COALESCE(is_waived, false) = false
      AND COALESCE(is_paid, false) = false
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
    appeal_id,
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
    v_appeal_id,
    p_payer_name,
    p_payer_phone,
    p_payer_email,
    v_settle_status,
    v_cleared_event_id,
    now(),
    CASE
      WHEN LOWER(p_reason) IN ('replace', 'replacement') THEN 'Replacement fee verified (₹' || p_amount::text || ')'
      WHEN LOWER(p_reason) = 'appeal' THEN 'Appeal fee verified (₹' || p_amount::text || ')' || COALESCE(' • ' || v_cleared_event_code, '')
      WHEN v_cleared_event_id IS NOT NULL THEN 'Paid for Event ' || COALESCE(v_cleared_event_code, v_cleared_event_id::text)
      ELSE 'Payment verified via Razorpay'
    END,
    p_raw_payload
  )
  ON CONFLICT (razorpay_payment_id) DO UPDATE
  SET
    status = EXCLUDED.status,
    allocated_to_item_id = COALESCE(college_payments.allocated_to_item_id, EXCLUDED.allocated_to_item_id),
    appeal_id = COALESCE(college_payments.appeal_id, EXCLUDED.appeal_id),
    updated_at = now()
  RETURNING id INTO v_inserted_id;

  -- 4. Apply PAID state to target records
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

  ELSIF LOWER(p_reason) = 'appeal' THEN
    IF v_appeal_id IS NOT NULL THEN
      UPDATE public.appeals
      SET is_paid = true,
          paid_at = now(),
          payment_id = v_inserted_id
      WHERE id = v_appeal_id
        AND college_affl_no = p_affl_no
        AND COALESCE(is_paid, false) = false;
    ELSE
      v_appeal_slots := GREATEST(1, FLOOR(p_amount / 500)::INT);
      WITH target_appeals AS (
        SELECT a.id
        FROM public.appeals a
        WHERE a.college_affl_no = p_affl_no
          AND COALESCE(a.is_waived, false) = false
          AND COALESCE(a.is_paid, false) = false
          AND (v_cleared_event_id IS NULL OR a.item_id = v_cleared_event_id)
        ORDER BY a.created_at ASC
        LIMIT v_appeal_slots
      ),
      updated_appeals AS (
        UPDATE public.appeals a
        SET is_paid = true,
            paid_at = now(),
            payment_id = v_inserted_id
        FROM target_appeals t
        WHERE a.id = t.id
        RETURNING a.id
      )
      SELECT ARRAY_AGG(id) INTO v_settled_appeal_ids FROM updated_appeals;

      IF v_settled_appeal_ids IS NOT NULL AND array_length(v_settled_appeal_ids, 1) > 0 THEN
        v_appeal_id := v_settled_appeal_ids[1];
      END IF;

      -- Fallback if item_id filter matched none: settle oldest unpaid appeal(s) for college
      IF v_appeal_id IS NULL THEN
        WITH fallback_appeals AS (
          SELECT a.id
          FROM public.appeals a
          WHERE a.college_affl_no = p_affl_no
            AND COALESCE(a.is_waived, false) = false
            AND COALESCE(a.is_paid, false) = false
          ORDER BY a.created_at ASC
          LIMIT v_appeal_slots
        ),
        updated_fallback AS (
          UPDATE public.appeals a
          SET is_paid = true,
              paid_at = now(),
              payment_id = v_inserted_id
          FROM fallback_appeals f
          WHERE a.id = f.id
          RETURNING a.id
        )
        SELECT ARRAY_AGG(id) INTO v_settled_appeal_ids FROM updated_fallback;

        IF v_settled_appeal_ids IS NOT NULL AND array_length(v_settled_appeal_ids, 1) > 0 THEN
          v_appeal_id := v_settled_appeal_ids[1];
        END IF;
      END IF;

      IF v_appeal_id IS NOT NULL THEN
        UPDATE public.college_payments
        SET appeal_id = COALESCE(appeal_id, v_appeal_id)
        WHERE id = v_inserted_id;
      END IF;
    END IF;

  ELSIF LOWER(p_reason) IN ('all', 'wsf_all') OR (v_total_outstanding > 0 AND p_amount >= v_total_outstanding) THEN
    UPDATE public.late_registrations
    SET is_paid = true,
        paid_at = now(),
        payment_id = v_inserted_id
    WHERE college_affl_no = p_affl_no
      AND COALESCE(is_paid, false) = false
      AND COALESCE(is_waived, false) = false;

    UPDATE public.appeals
    SET is_paid = true,
        paid_at = now(),
        payment_id = v_inserted_id
    WHERE college_affl_no = p_affl_no
      AND COALESCE(is_paid, false) = false
      AND COALESCE(is_waived, false) = false;

    UPDATE public.colleges
    SET manual_fine_amount = 0,
        fine_reason = NULL
    WHERE affl_no = p_affl_no;

  ELSIF v_cleared_event_id IS NOT NULL THEN
    UPDATE public.late_registrations
    SET is_paid = true,
        paid_at = now(),
        payment_id = v_inserted_id
    WHERE college_affl_no = p_affl_no
      AND item_id = v_cleared_event_id
      AND COALESCE(is_paid, false) = false;
  END IF;

  -- 5. Re-evaluate college fine_status across late_registrations, appeals, and manual_fine_amount
  SELECT COUNT(*) INTO v_unsettled_late_count
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no
    AND COALESCE(is_waived, false) = false
    AND COALESCE(is_paid, false) = false;

  SELECT COUNT(*) INTO v_unsettled_appeal_count
  FROM public.appeals
  WHERE college_affl_no = p_affl_no
    AND COALESCE(is_waived, false) = false
    AND COALESCE(is_paid, false) = false;

  SELECT COALESCE(manual_fine_amount, 0) INTO v_manual_amount
  FROM public.colleges
  WHERE affl_no = p_affl_no;

  UPDATE public.colleges
  SET fine_status = (v_unsettled_late_count > 0 OR v_unsettled_appeal_count > 0 OR v_manual_amount > 0)
  WHERE affl_no = p_affl_no;

  RETURN jsonb_build_object(
    'success', true,
    'payment_id', v_inserted_id,
    'college_affl_no', p_affl_no,
    'amount', p_amount,
    'cleared_event_id', v_cleared_event_id,
    'cleared_event_code', v_cleared_event_code,
    'appeal_id', v_appeal_id,
    'fine_status_active', (v_unsettled_late_count > 0 OR v_unsettled_appeal_count > 0 OR v_manual_amount > 0)
  );
END;
$function$;

-- 5. Update sync_all_late_registrations() so fine_status check preserves appeal fines
DROP FUNCTION IF EXISTS public.sync_all_late_registrations();

CREATE OR REPLACE FUNCTION public.sync_all_late_registrations()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $sync$
DECLARE
  v_synced_count INT := 0;
  v_rec RECORD;
  v_sub RECORD;
  v_kind TEXT;
  v_dl RECORD;
  v_reg_deadline TIMESTAMPTZ;
  v_fine_end TIMESTAMPTZ;
  v_super_fine_end TIMESTAMPTZ;
  v_fine_tier TEXT;
  v_fine_amount INT;
  v_late_reason TEXT;
  v_chest_no TEXT;
  v_settings RECORD;
BEGIN
  SELECT * INTO v_settings FROM public.fest_settings LIMIT 1;

  -- 1. Process candidate registration late entries (per registration)
  FOR v_rec IN
    SELECT
      r.id AS reg_id,
      r.item_id,
      r.college_affl_no,
      r.cic_no,
      r.chest_no,
      r.created_at,
      e.mode,
      e.is_screening,
      e.is_submission,
      e.reg_deadline AS item_reg_deadline,
      e.fine_deadline AS item_fine_deadline
    FROM public.registrations r
    JOIN public.events e ON e.item_id = r.item_id
  LOOP
    IF COALESCE(v_rec.is_screening, false) = true OR COALESCE(v_rec.mode::text, '') = 'screening' THEN
      v_kind := 'screening';
    ELSIF COALESCE(v_rec.is_submission, false) = true OR COALESCE(v_rec.mode::text, '') = 'submission' THEN
      v_kind := 'submission';
    ELSIF LOWER(COALESCE(v_rec.mode::text, '')) IN ('onstage', 'on_stage', 'on stage') THEN
      v_kind := 'onstage';
    ELSIF LOWER(COALESCE(v_rec.mode::text, '')) IN ('offstage', 'off_stage', 'off stage') THEN
      v_kind := 'offstage';
    ELSE
      v_kind := 'general';
    END IF;

    SELECT * INTO v_dl FROM public.event_deadline_settings WHERE event_kind = v_kind LIMIT 1;
    IF NOT FOUND THEN
      SELECT * INTO v_dl FROM public.event_deadline_settings WHERE event_kind = 'general' LIMIT 1;
    END IF;

    IF v_dl.id IS NOT NULL THEN
      v_reg_deadline := v_dl.no_fine_deadline;
      v_fine_end := v_dl.fine_deadline;
      v_super_fine_end := CASE
        WHEN COALESCE(v_dl.has_super_fine, true) THEN COALESCE(v_dl.super_fine_deadline, v_fine_end)
        ELSE v_fine_end
      END;
    ELSE
      v_reg_deadline := COALESCE(v_rec.item_reg_deadline, v_settings.reg_deadline);
      v_fine_end := COALESCE(v_rec.item_fine_deadline, v_settings.fine_deadline);
      v_super_fine_end := v_fine_end;
    END IF;

    v_reg_deadline := COALESCE(v_reg_deadline, v_rec.item_reg_deadline, v_settings.reg_deadline);

    IF v_reg_deadline IS NOT NULL AND v_rec.created_at > v_reg_deadline THEN
      IF v_fine_end IS NOT NULL AND v_rec.created_at <= v_fine_end THEN
        v_fine_tier := 'fine';
        v_fine_amount := COALESCE(v_dl.fine_amount, 500);
        v_late_reason := 'Fine Period (₹' || v_fine_amount || ') — within fine window';
      ELSE
        v_fine_tier := 'super_fine';
        v_fine_amount := COALESCE(v_dl.super_fine_amount, 1000);
        v_late_reason := 'Super Fine Period (₹' || v_fine_amount || ') — super fine window';
      END IF;

      INSERT INTO public.late_registrations (
        item_id,
        college_affl_no,
        cic_no,
        chest_no,
        late_reason,
        fine_tier,
        fine_amount,
        effective_deadline,
        registered_at
      )
      VALUES (
        v_rec.item_id,
        v_rec.college_affl_no,
        v_rec.cic_no,
        v_rec.chest_no,
        v_late_reason,
        v_fine_tier,
        v_fine_amount,
        v_reg_deadline,
        v_rec.created_at
      )
      ON CONFLICT (item_id, chest_no) DO UPDATE
      SET
        cic_no = COALESCE(EXCLUDED.cic_no, public.late_registrations.cic_no),
        late_reason = COALESCE(public.late_registrations.late_reason, EXCLUDED.late_reason),
        fine_tier = COALESCE(public.late_registrations.fine_tier, EXCLUDED.fine_tier),
        fine_amount = COALESCE(public.late_registrations.fine_amount, EXCLUDED.fine_amount),
        effective_deadline = COALESCE(public.late_registrations.effective_deadline, EXCLUDED.effective_deadline),
        registered_at = COALESCE(public.late_registrations.registered_at, EXCLUDED.registered_at);

      v_synced_count := v_synced_count + 1;
    END IF;
  END LOOP;

  -- 2. Process pre-fest video / link submission late entries (PER COLLEGE per tier)
  FOR v_sub IN
    SELECT
      ps.college_affl_no,
      ps.submitted_at,
      e.is_screening,
      e.mode
    FROM public.prefest_submissions ps
    JOIN public.events e ON e.id = ps.event_id
    ORDER BY ps.submitted_at ASC
  LOOP
    IF COALESCE(v_sub.is_screening, false) = true OR COALESCE(v_sub.mode::text, '') = 'screening' THEN
      v_kind := 'screening';
    ELSE
      v_kind := 'submission';
    END IF;

    SELECT * INTO v_dl FROM public.event_deadline_settings WHERE event_kind = v_kind LIMIT 1;
    IF v_dl.id IS NOT NULL AND v_dl.link_no_fine_deadline IS NOT NULL THEN
      IF v_sub.submitted_at > v_dl.link_no_fine_deadline THEN
        IF v_dl.link_fine_deadline IS NOT NULL AND v_sub.submitted_at <= v_dl.link_fine_deadline THEN
          v_fine_tier := 'fine';
          v_fine_amount := COALESCE(v_dl.link_fine_amount, 500);
          v_chest_no := 'COLLEGE-LINK-FINE';
          v_late_reason := 'College Link Submission Fine (₹' || v_fine_amount || ') — 1hr fine window';
        ELSE
          v_fine_tier := CASE WHEN COALESCE(v_dl.link_has_super_fine, false) THEN 'super_fine' ELSE 'fine' END;
          v_fine_amount := CASE
            WHEN COALESCE(v_dl.link_has_super_fine, false) THEN COALESCE(v_dl.link_super_fine_amount, 1000)
            ELSE COALESCE(v_dl.link_fine_amount, 500)
          END;
          v_chest_no := CASE WHEN v_fine_tier = 'super_fine' THEN 'COLLEGE-LINK-SUPER' ELSE 'COLLEGE-LINK-FINE' END;
          v_late_reason := CASE
            WHEN v_fine_tier = 'super_fine'
              THEN 'College Link Submission Super Fine (₹' || v_fine_amount || ') — 1hr super fine window'
            ELSE 'College Link Submission Fine (₹' || v_fine_amount || ') — 1hr fine window'
          END;
        END IF;

        INSERT INTO public.late_registrations (
          item_id,
          college_affl_no,
          cic_no,
          chest_no,
          late_reason,
          fine_tier,
          fine_amount,
          effective_deadline,
          registered_at
        )
        VALUES (
          NULL,
          v_sub.college_affl_no,
          NULL,
          v_chest_no,
          v_late_reason,
          v_fine_tier,
          v_fine_amount,
          v_dl.link_no_fine_deadline,
          v_sub.submitted_at
        )
        ON CONFLICT (college_affl_no, fine_tier) WHERE item_id IS NULL DO NOTHING;

        v_synced_count := v_synced_count + 1;
      END IF;
    END IF;
  END LOOP;

  -- 3. Flag all colleges that have active unsettled late entries, appeal fees, or manual fines
  UPDATE public.colleges c
  SET fine_status = (
    EXISTS (
      SELECT 1 FROM public.late_registrations lr
      WHERE lr.college_affl_no = c.affl_no
        AND COALESCE(lr.is_waived, false) = false
        AND COALESCE(lr.is_paid, false) = false
    )
    OR EXISTS (
      SELECT 1 FROM public.appeals a
      WHERE a.college_affl_no = c.affl_no
        AND COALESCE(a.is_waived, false) = false
        AND COALESCE(a.is_paid, false) = false
    )
    OR COALESCE(c.manual_fine_amount, 0) > 0
  )
  WHERE c.affl_no IS NOT NULL;

  RETURN v_synced_count;
END;
$sync$;

REVOKE EXECUTE ON FUNCTION public.sync_all_late_registrations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_all_late_registrations() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
