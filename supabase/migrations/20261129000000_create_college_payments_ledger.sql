-- Migration: 20261129000000_create_college_payments_ledger.sql
-- Description: Create college_payments table for tracking Razorpay & offline festival fee settlements,
--              with RLS policies and safe atomic reconciliation procedure.

BEGIN;

-- 1. Create college_payments table
CREATE TABLE IF NOT EXISTS public.college_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_affl_no INT NOT NULL REFERENCES public.colleges(affl_no) ON DELETE CASCADE,
  amount INT NOT NULL CHECK (amount > 0),
  payment_reason TEXT NOT NULL CHECK (payment_reason IN ('late_fine', 'super_fine', 'appeal', 'replacement', 'manual_fine', 'wsf_fund', 'general')),
  payment_method TEXT NOT NULL DEFAULT 'razorpay',
  razorpay_payment_id TEXT UNIQUE,
  tracking_token TEXT,
  item_id INT REFERENCES public.events(item_id) ON DELETE SET NULL,
  event_code TEXT,
  payer_name TEXT,
  payer_phone TEXT,
  payer_email TEXT,
  status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('pending', 'verified', 'rejected')),
  allocated_to_item_id INT REFERENCES public.events(item_id) ON DELETE SET NULL,
  settled_at TIMESTAMPTZ DEFAULT now(),
  notes TEXT,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Indexes for fast filtering & lookup
CREATE INDEX IF NOT EXISTS idx_college_payments_affl ON public.college_payments(college_affl_no);
CREATE INDEX IF NOT EXISTS idx_college_payments_status ON public.college_payments(status);
CREATE INDEX IF NOT EXISTS idx_college_payments_rzp_id ON public.college_payments(razorpay_payment_id);
CREATE INDEX IF NOT EXISTS idx_college_payments_reason ON public.college_payments(payment_reason);
CREATE INDEX IF NOT EXISTS idx_college_payments_created ON public.college_payments(created_at DESC);

-- 3. Row Level Security Policies
ALTER TABLE public.college_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "College payments viewable by college and admin" ON public.college_payments;
CREATE POLICY "College payments viewable by college and admin"
  ON public.college_payments FOR SELECT
  USING (
    public.auth_user_role() IN ('admin', 'convenor') OR
    college_affl_no = public.auth_user_affl_no()
  );

DROP POLICY IF EXISTS "Colleges can insert pending payments" ON public.college_payments;
CREATE POLICY "Colleges can insert pending payments"
  ON public.college_payments FOR INSERT
  WITH CHECK (
    public.auth_user_role() IN ('admin', 'convenor') OR
    college_affl_no = public.auth_user_affl_no()
  );

DROP POLICY IF EXISTS "Admins can manage all payments" ON public.college_payments;
CREATE POLICY "Admins can manage all payments"
  ON public.college_payments FOR ALL
  USING (public.auth_user_role() = 'admin');

-- 4. Enable Supabase Realtime for live updates on college_payments
ALTER TABLE public.college_payments REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.college_payments;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 5. Safe Atomic Settlement Procedure
CREATE OR REPLACE FUNCTION public.reconcile_college_payment_tx(
  p_affl_no INT,
  p_amount INT,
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
    RAISE EXCEPTION 'College affiliation % not found', p_affl_no;
  END IF;

  -- Compute current outstanding fines for this college
  SELECT COALESCE(SUM(fine_amount), 0) INTO v_total_outstanding
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no AND is_waived IS FALSE;

  v_manual_amount := COALESCE(v_col.manual_fine_amount, 0);
  v_total_outstanding := v_total_outstanding + v_manual_amount;

  -- 1. Targeted Event Settlement (LATE or SUPER fine on specific event)
  IF p_item_id IS NOT NULL THEN
    v_cleared_event_id := p_item_id;

    -- Waive late registrations for this specific event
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

  -- 2. Full Settlement: If reason is 'all' or amount covers the complete outstanding balance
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

  -- 3. Administrative Manual Fine Settlement
  ELSIF LOWER(p_reason) IN ('admin', 'manual_fine') THEN
    UPDATE public.colleges
    SET manual_fine_amount = GREATEST(0, manual_fine_amount - p_amount),
        fine_reason = CASE WHEN manual_fine_amount - p_amount <= 0 THEN NULL ELSE fine_reason END
    WHERE affl_no = p_affl_no;

  -- 4. Otherwise, if amount matches exactly 1 pending late registration event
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
    ELSE
      -- Payment cannot be matched automatically without risking over-allocation;
      -- record as verified payment credit awaiting 1-click allocation
      v_settle_status := 'verified';
    END IF;
  END IF;

  -- Re-evaluate college fine_status
  SELECT COUNT(*) INTO v_unwaived_count
  FROM public.late_registrations
  WHERE college_affl_no = p_affl_no AND is_waived IS FALSE;

  SELECT manual_fine_amount INTO v_manual_amount
  FROM public.colleges
  WHERE affl_no = p_affl_no;

  UPDATE public.colleges
  SET fine_status = (v_unwaived_count > 0 OR COALESCE(v_manual_amount, 0) > 0)
  WHERE affl_no = p_affl_no;

  -- Record in college_payments ledger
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
    raw_payload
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

  RETURN jsonb_build_object(
    'success', true,
    'payment_id', v_inserted_id,
    'college_affl_no', p_affl_no,
    'amount', p_amount,
    'cleared_event_id', v_cleared_event_id,
    'cleared_event_code', v_cleared_event_code,
    'remaining_unwaived', v_unwaived_count,
    'fine_status', (v_unwaived_count > 0 OR COALESCE(v_manual_amount, 0) > 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.reconcile_college_payment_tx(INT, INT, TEXT, TEXT, TEXT, INT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated, service_role, anon;

COMMIT;
