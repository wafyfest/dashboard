-- ============================================================================
-- Wafy State Arts Fest 2026 — Stage Result Handover Schema
-- Run this in your FIRST (MAIN) Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.result_handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_number INT NOT NULL CHECK (stage_number BETWEEN 1 AND 6),
  stage_name TEXT NOT NULL,
  item_id INT NOT NULL,
  event_name TEXT NOT NULL,
  event_code TEXT DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('REQUESTED', 'PICKED_UP')) DEFAULT 'REQUESTED',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  picked_up_at TIMESTAMPTZ,
  UNIQUE (stage_number, item_id)
);

CREATE INDEX IF NOT EXISTS idx_result_handovers_stage_status
  ON public.result_handovers (stage_number ASC, status, requested_at DESC);

ALTER TABLE public.result_handovers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read result_handovers" ON public.result_handovers;
CREATE POLICY "Public read result_handovers"
  ON public.result_handovers FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public write result_handovers" ON public.result_handovers;
CREATE POLICY "Public write result_handovers"
  ON public.result_handovers FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.result_handovers TO anon, authenticated, service_role;

-- Enable Supabase Realtime if publication exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.result_handovers;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
