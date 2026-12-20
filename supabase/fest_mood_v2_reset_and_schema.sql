-- ============================================================================
-- Wafy State Arts Fest 2026 — Fest Mood v2 Schema & Cleanup
-- Run this in your SECONDARY (GAME) Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Clear old test/dummy data & remove Campus Buzz data safely
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'public.college_stories',
    'public.campus_buzz',
    'public.stage_cheers',
    'public.fest_polls',
    'public.poll_votes'
  ] LOOP
    IF to_regclass(tbl) IS NOT NULL THEN
      EXECUTE format('TRUNCATE TABLE %s RESTART IDENTITY CASCADE', tbl);
    END IF;
  END LOOP;
END $$;

-- 2. Fest Committee Highlight Posts (Ordered latest -> oldest)
CREATE TABLE IF NOT EXISTS public.fest_highlights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  caption TEXT DEFAULT '',
  created_by TEXT DEFAULT 'festmood@wafyfest.in',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fest_highlights_created_at
  ON public.fest_highlights (created_at DESC);

-- 3. Participant Cheers for Ongoing & Finished Programmes
CREATE TABLE IF NOT EXISTS public.participant_cheers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id INT NOT NULL,
  cic_no TEXT NOT NULL,
  chest_no TEXT,
  student_name TEXT NOT NULL,
  college_affl_no INT NOT NULL,
  college_name TEXT NOT NULL,
  cheer_count BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (item_id, cic_no)
);

CREATE INDEX IF NOT EXISTS idx_participant_cheers_item_count
  ON public.participant_cheers (item_id, cheer_count DESC);

-- Atomic RPC for 5-second fan cheer increments
CREATE OR REPLACE FUNCTION public.increment_participant_cheer(
  p_item_id INT,
  p_cic_no TEXT,
  p_chest_no TEXT,
  p_student_name TEXT,
  p_college_affl_no INT,
  p_college_name TEXT
)
RETURNS BIGINT AS $$
DECLARE
  new_count BIGINT;
BEGIN
  INSERT INTO public.participant_cheers (
    item_id, cic_no, chest_no, student_name, college_affl_no, college_name, cheer_count, updated_at
  )
  VALUES (
    p_item_id, p_cic_no, p_chest_no, p_student_name, p_college_affl_no, p_college_name, 1, NOW()
  )
  ON CONFLICT (item_id, cic_no)
  DO UPDATE SET
    cheer_count = public.participant_cheers.cheer_count + 1,
    chest_no = COALESCE(EXCLUDED.chest_no, public.participant_cheers.chest_no),
    student_name = EXCLUDED.student_name,
    college_name = EXCLUDED.college_name,
    updated_at = NOW()
  RETURNING cheer_count INTO new_count;

  RETURN new_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4. Row Level Security & Grants
ALTER TABLE public.fest_highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_cheers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read fest_highlights" ON public.fest_highlights;
CREATE POLICY "Public read fest_highlights"
  ON public.fest_highlights FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read participant_cheers" ON public.participant_cheers;
CREATE POLICY "Public read participant_cheers"
  ON public.participant_cheers FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.fest_highlights TO anon, authenticated;
GRANT ALL ON public.fest_highlights TO service_role;
GRANT SELECT ON public.participant_cheers TO anon, authenticated;
GRANT ALL ON public.participant_cheers TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_participant_cheer(INT, TEXT, TEXT, TEXT, INT, TEXT) TO anon, authenticated, service_role;
