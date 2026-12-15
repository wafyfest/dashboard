-- ============================================================================
-- Wafy State Arts Fest 2026 — Dynamic Wishes & Duas Table
-- Run this in your SECONDARY Supabase SQL Editor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fest_wishes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author TEXT NOT NULL DEFAULT 'Well-wisher',
  campus TEXT NOT NULL DEFAULT 'Wafy Community',
  message TEXT NOT NULL CHECK (char_length(message) <= 160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fest_wishes_created_at
  ON public.fest_wishes (created_at DESC);

ALTER TABLE public.fest_wishes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read fest_wishes" ON public.fest_wishes;
CREATE POLICY "Public read fest_wishes"
  ON public.fest_wishes FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.fest_wishes TO anon, authenticated;
GRANT ALL PRIVILEGES ON public.fest_wishes TO service_role;
