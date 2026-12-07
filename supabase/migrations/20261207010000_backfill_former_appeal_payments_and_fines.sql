-- ====================================================================
-- Migration: Backfill Former Appeal Payments & Enforce Unpaid Appeal Fines
-- Description:
-- 1. Ensures any legacy appeals without college_affl_no are linked to
--    their college and stamped with fee_amount = 500.
-- 2. Reconciles existing verified payments in college_payments where
--    payment_reason = 'appeal' against former appeals submitted by that
--    college (matching explicit appeal_id, item_id/event_code, then FIFO).
-- 3. Leaves unallotted/unpaid former appeals as is_paid = false (₹500 due)
--    and refreshes colleges.fine_status across all institutions.
-- ====================================================================

BEGIN;

-- 1. Backfill missing college_affl_no on any legacy appeals (best-effort)
UPDATE public.appeals a
SET college_affl_no = r.college_affl_no
FROM public.registrations r
WHERE a.college_affl_no IS NULL
  AND a.item_id IS NOT NULL
  AND a.chest_no IS NOT NULL
  AND r.item_id = a.item_id
  AND TRIM(r.chest_no) = TRIM(a.chest_no);

UPDATE public.appeals a
SET college_affl_no = c.affl_no
FROM public.colleges c
WHERE a.college_affl_no IS NULL
  AND (a.mobile_number = c.team_manager_phone OR a.mobile_number = c.staff_coordinator_phone);

UPDATE public.appeals
SET fee_amount = 500
WHERE fee_amount IS NULL OR fee_amount <= 0;

-- 2. Reconcile all existing verified 'appeal' payments against former appeals
DO $$
DECLARE
  v_pay RECORD;
  v_target_item_id INT;
  v_slots INT;
  v_already_linked INT;
  v_remaining INT;
  v_settled_ids UUID[];
  v_first_appeal_id UUID;
  v_first_item_id INT;
BEGIN
  FOR v_pay IN
    SELECT
      cp.id,
      cp.college_affl_no,
      cp.amount,
      cp.item_id,
      cp.allocated_to_item_id,
      cp.event_code,
      cp.appeal_id,
      cp.settled_at,
      cp.created_at
    FROM public.college_payments cp
    WHERE LOWER(COALESCE(cp.payment_reason, '')) = 'appeal'
      AND cp.status = 'verified'
    ORDER BY cp.created_at ASC
  LOOP
    v_target_item_id := COALESCE(v_pay.allocated_to_item_id, v_pay.item_id);

    IF v_target_item_id IS NULL AND v_pay.event_code IS NOT NULL THEN
      SELECT e.item_id INTO v_target_item_id
      FROM public.events e
      WHERE UPPER(e.item_code) = UPPER(TRIM(v_pay.event_code))
      LIMIT 1;
    END IF;

    -- Each ₹500 covers 1 appeal (minimum 1 slot for a verified appeal payment)
    v_slots := GREATEST(1, FLOOR(COALESCE(v_pay.amount, 500) / 500)::INT);
    v_first_appeal_id := v_pay.appeal_id;
    v_first_item_id := v_target_item_id;

    -- Step A: If payment explicitly references an appeal_id, mark that appeal paid first
    IF v_pay.appeal_id IS NOT NULL THEN
      UPDATE public.appeals
      SET is_paid = true,
          paid_at = COALESCE(paid_at, v_pay.settled_at, v_pay.created_at, now()),
          payment_id = COALESCE(payment_id, v_pay.id)
      WHERE id = v_pay.appeal_id
        AND college_affl_no = v_pay.college_affl_no
        AND COALESCE(is_waived, false) = false;
    END IF;

    -- Count appeals already linked to this payment (idempotency)
    SELECT COUNT(*) INTO v_already_linked
    FROM public.appeals
    WHERE payment_id = v_pay.id;

    v_remaining := GREATEST(0, v_slots - v_already_linked);

    -- Step B: Match unpaid/unwaived appeals for the same college & item_id first
    IF v_remaining > 0 AND v_target_item_id IS NOT NULL THEN
      WITH matched_by_item AS (
        SELECT a.id
        FROM public.appeals a
        WHERE a.college_affl_no = v_pay.college_affl_no
          AND a.item_id = v_target_item_id
          AND COALESCE(a.is_paid, false) = false
          AND COALESCE(a.is_waived, false) = false
        ORDER BY a.created_at ASC
        LIMIT v_remaining
      ),
      updated_by_item AS (
        UPDATE public.appeals a
        SET is_paid = true,
            paid_at = COALESCE(v_pay.settled_at, v_pay.created_at, now()),
            payment_id = v_pay.id
        FROM matched_by_item m
        WHERE a.id = m.id
        RETURNING a.id
      )
      SELECT ARRAY_AGG(id) INTO v_settled_ids FROM updated_by_item;

      IF v_settled_ids IS NOT NULL AND array_length(v_settled_ids, 1) > 0 THEN
        v_remaining := v_remaining - array_length(v_settled_ids, 1);
        IF v_first_appeal_id IS NULL THEN
          v_first_appeal_id := v_settled_ids[1];
        END IF;
      END IF;
    END IF;

    -- Step C: Fall back to oldest unpaid/unwaived former appeals for the same college
    IF v_remaining > 0 THEN
      WITH matched_fifo AS (
        SELECT a.id
        FROM public.appeals a
        WHERE a.college_affl_no = v_pay.college_affl_no
          AND COALESCE(a.is_paid, false) = false
          AND COALESCE(a.is_waived, false) = false
        ORDER BY a.created_at ASC
        LIMIT v_remaining
      ),
      updated_fifo AS (
        UPDATE public.appeals a
        SET is_paid = true,
            paid_at = COALESCE(v_pay.settled_at, v_pay.created_at, now()),
            payment_id = v_pay.id
        FROM matched_fifo m
        WHERE a.id = m.id
        RETURNING a.id
      )
      SELECT ARRAY_AGG(id) INTO v_settled_ids FROM updated_fifo;

      IF v_settled_ids IS NOT NULL AND array_length(v_settled_ids, 1) > 0 THEN
        IF v_first_appeal_id IS NULL THEN
          v_first_appeal_id := v_settled_ids[1];
        END IF;
      END IF;
    END IF;

    -- Backfill appeal_id / item_id on the college_payments row when resolved
    IF v_first_appeal_id IS NOT NULL THEN
      IF v_first_item_id IS NULL THEN
        SELECT item_id INTO v_first_item_id
        FROM public.appeals
        WHERE id = v_first_appeal_id;
      END IF;

      UPDATE public.college_payments
      SET appeal_id = COALESCE(appeal_id, v_first_appeal_id),
          item_id = COALESCE(item_id, v_first_item_id),
          allocated_to_item_id = COALESCE(allocated_to_item_id, v_first_item_id),
          updated_at = now()
      WHERE id = v_pay.id;
    END IF;
  END LOOP;
END $$;

-- 3. Recompute fine_status for all colleges (colleges with unpaid former appeals get fine_status = true)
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

NOTIFY pgrst, 'reload schema';

COMMIT;
