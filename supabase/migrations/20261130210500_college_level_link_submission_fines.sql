-- ====================================================================
-- Migration: College-Level Link Submission Fines (not per-event)
-- Description:
-- 1. Allows late_registrations.item_id to be NULL for college-wide
--    link submission fines (1 fine per college per fine tier window:
--    ₹500 for 'fine' 1hr window, ₹1000 for 'super_fine' 1hr window).
-- 2. Adds partial unique index on (college_affl_no, fine_tier) WHERE item_id IS NULL.
-- 3. Consolidates existing per-event link submission fine rows into
--    single college-level rows per (college_affl_no, fine_tier).
-- 4. Updates sync_all_late_registrations() to record link submission
--    fines per college per tier instead of per item/event.
-- ====================================================================

BEGIN;

-- 1. Make item_id nullable so college-wide link fines are not tied to a single event
ALTER TABLE public.late_registrations
  ALTER COLUMN item_id DROP NOT NULL;

-- 2. Unique constraint for college-wide link submission fines (one per college per tier)
CREATE UNIQUE INDEX IF NOT EXISTS uq_late_registrations_college_link_tier
  ON public.late_registrations (college_affl_no, fine_tier)
  WHERE item_id IS NULL;

-- 3. Consolidate any existing per-event link submission rows into college-level rows
WITH existing_link_rows AS (
  SELECT
    college_affl_no,
    COALESCE(fine_tier, 'fine') AS fine_tier,
    MAX(fine_amount) AS fine_amount,
    BOOL_OR(COALESCE(is_paid, false)) AS is_paid,
    MIN(paid_at) AS paid_at,
    (ARRAY_AGG(payment_id) FILTER (WHERE payment_id IS NOT NULL))[1] AS payment_id,
    BOOL_OR(COALESCE(is_waived, false)) AS is_waived,
    MIN(waived_at) AS waived_at,
    MIN(effective_deadline) AS effective_deadline,
    MIN(registered_at) AS registered_at
  FROM public.late_registrations
  WHERE item_id IS NOT NULL
    AND late_reason ILIKE '%Link Submission%'
  GROUP BY college_affl_no, COALESCE(fine_tier, 'fine')
)
INSERT INTO public.late_registrations (
  item_id,
  college_affl_no,
  cic_no,
  chest_no,
  late_reason,
  fine_tier,
  fine_amount,
  is_paid,
  paid_at,
  payment_id,
  is_waived,
  waived_at,
  effective_deadline,
  registered_at
)
SELECT
  NULL,
  college_affl_no,
  NULL,
  CASE WHEN fine_tier = 'super_fine' THEN 'COLLEGE-LINK-SUPER' ELSE 'COLLEGE-LINK-FINE' END,
  CASE
    WHEN fine_tier = 'super_fine'
      THEN 'College Link Submission Super Fine (₹' || COALESCE(fine_amount, 1000) || ') — 1hr super fine window'
    ELSE 'College Link Submission Fine (₹' || COALESCE(fine_amount, 500) || ') — 1hr fine window'
  END,
  fine_tier,
  COALESCE(fine_amount, CASE WHEN fine_tier = 'super_fine' THEN 1000 ELSE 500 END),
  is_paid,
  paid_at,
  payment_id,
  is_waived,
  waived_at,
  effective_deadline,
  registered_at
FROM existing_link_rows
ON CONFLICT (college_affl_no, fine_tier) WHERE item_id IS NULL DO NOTHING;

-- Remove old per-event link submission rows now that they are consolidated on the college
DELETE FROM public.late_registrations
WHERE item_id IS NOT NULL
  AND late_reason ILIKE '%Link Submission%';

-- 4. Update sync_all_late_registrations() to charge link submission fines per college per tier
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

  -- -------------------------------------------------------------
  -- 1. Process candidate registration late entries (per registration)
  -- -------------------------------------------------------------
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

  -- -------------------------------------------------------------
  -- 2. Process pre-fest video / link submission late entries (PER COLLEGE per tier)
  --    Once a college submits any link in a fine window, they are charged
  --    once for that window (₹500 for 1st hr, ₹1000 for 2nd hr), not per event.
  -- -------------------------------------------------------------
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

  -- -------------------------------------------------------------
  -- 3. Flag all colleges that have active unsettled late entries or manual fines
  -- -------------------------------------------------------------
  UPDATE public.colleges c
  SET fine_status = (
    EXISTS (
      SELECT 1 FROM public.late_registrations lr
      WHERE lr.college_affl_no = c.affl_no
        AND COALESCE(lr.is_waived, false) = false
        AND COALESCE(lr.is_paid, false) = false
    )
    OR COALESCE(c.manual_fine_amount, 0) > 0
  )
  WHERE c.affl_no IS NOT NULL;

  RETURN v_synced_count;
END;
$sync$;

REVOKE EXECUTE ON FUNCTION public.sync_all_late_registrations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_all_late_registrations() TO authenticated, service_role;

-- Run sync immediately
SELECT public.sync_all_late_registrations();

COMMIT;
