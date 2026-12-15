-- ============================================================================
-- Wafy State Arts Fest 2026 — Fest Mood Phase 3 Upgrade
-- (College Fan Cup, Moderated Anonymous Shoutouts, Live Stage Tracker)
-- Run this in your SECONDARY Supabase SQL Editor.
-- ============================================================================

-- 1. Personal Fan Points tracking on students_cache
ALTER TABLE public.students_cache
  ADD COLUMN IF NOT EXISTS fan_points_contributed INT NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.add_student_fan_points(
  p_cicno TEXT,
  p_points INT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_total INT;
BEGIN
  UPDATE public.students_cache
  SET fan_points_contributed = GREATEST(0, fan_points_contributed + p_points)
  WHERE cicno = p_cicno
  RETURNING fan_points_contributed INTO v_total;

  RETURN COALESCE(v_total, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.add_student_fan_points(TEXT, INT) TO anon, authenticated, service_role;

-- 2. Moderated Anonymous Shoutouts columns on campus_buzz
ALTER TABLE public.campus_buzz
  ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS target_aff_no TEXT;

CREATE INDEX IF NOT EXISTS idx_campus_buzz_pending_anon
  ON public.campus_buzz (created_at DESC)
  WHERE is_anonymous = TRUE AND is_approved = FALSE AND is_hidden = FALSE;

DROP POLICY IF EXISTS "Public read visible campus_buzz" ON public.campus_buzz;
CREATE POLICY "Public read visible campus_buzz"
  ON public.campus_buzz FOR SELECT
  TO anon, authenticated
  USING (is_hidden = FALSE AND is_approved = TRUE);

-- 3. Unofficial "College Fan Cup" Live View
-- Combines:
--   - Stage Cheers: 1 pt per 10 cheers
--   - Stories Posted: 15 pts per story
--   - Campus Buzz & Shoutouts: 10 pts per approved visible post
--   - Poll Participation: 5 pts per vote cast
CREATE OR REPLACE VIEW public.college_fan_cup
WITH (security_invoker = true) AS
WITH all_colleges AS (
  SELECT DISTINCT aff_no, college_name
  FROM public.students_cache
),
cheer_pts AS (
  SELECT aff_no, FLOOR(COALESCE(cheer_count, 0) / 10)::BIGINT AS pts, COALESCE(cheer_count, 0) AS raw_cheers
  FROM public.stage_cheers
),
story_pts AS (
  SELECT aff_no, (COUNT(*) * 15)::BIGINT AS pts, COUNT(*)::INT AS story_count
  FROM public.college_stories
  WHERE is_hidden = FALSE
  GROUP BY aff_no
),
buzz_pts AS (
  SELECT aff_no, (COUNT(*) * 10)::BIGINT AS pts, COUNT(*)::INT AS buzz_count
  FROM public.campus_buzz
  WHERE is_hidden = FALSE AND is_approved = TRUE
  GROUP BY aff_no
),
vote_pts AS (
  SELECT sc.aff_no, (COUNT(*) * 5)::BIGINT AS pts, COUNT(*)::INT AS vote_count
  FROM public.poll_votes pv
  JOIN public.students_cache sc ON sc.cicno = pv.cicno
  GROUP BY sc.aff_no
)
SELECT
  c.aff_no,
  c.college_name,
  (
    COALESCE(ch.pts, 0) +
    COALESCE(st.pts, 0) +
    COALESCE(bz.pts, 0) +
    COALESCE(vp.pts, 0)
  )::BIGINT AS fan_points,
  COALESCE(ch.raw_cheers, 0)::BIGINT AS cheers_count,
  COALESCE(st.story_count, 0)::INT AS stories_count,
  COALESCE(bz.buzz_count, 0)::INT AS buzz_count,
  COALESCE(vp.vote_count, 0)::INT AS votes_count
FROM all_colleges c
LEFT JOIN cheer_pts ch ON ch.aff_no = c.aff_no
LEFT JOIN story_pts st ON st.aff_no = c.aff_no
LEFT JOIN buzz_pts bz ON bz.aff_no = c.aff_no
LEFT JOIN vote_pts vp ON vp.aff_no = c.aff_no
ORDER BY fan_points DESC, c.aff_no ASC;

GRANT SELECT ON public.college_fan_cup TO anon, authenticated, service_role;

-- 4. "Who's On Stage Right Now?" Live Stage Status Tracker
CREATE TABLE IF NOT EXISTS public.live_stages (
  stage_id TEXT PRIMARY KEY,
  stage_name TEXT NOT NULL,
  current_event TEXT NOT NULL,
  current_college_aff TEXT,
  status TEXT NOT NULL CHECK (status IN ('ON_STAGE', 'CALLING_GREEN_ROOM', 'UPCOMING', 'BREAK')) DEFAULT 'UPCOMING',
  next_event TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.live_stages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read live_stages" ON public.live_stages;
CREATE POLICY "Public read live_stages"
  ON public.live_stages FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.live_stages TO anon, authenticated;
GRANT ALL PRIVILEGES ON public.live_stages TO service_role;

-- Seed default stages if empty
INSERT INTO public.live_stages (stage_id, stage_name, current_event, current_college_aff, status, next_event)
VALUES
  ('stage-1', 'Main Stage (Al-Hamra)', 'Arabic Extempore Elocution (Senior)', '101', 'ON_STAGE', 'State Wafy Debate Finals'),
  ('stage-2', 'Stage 2 (Al-Noor)', 'Group Nasheed & Traditional Duff', '104', 'CALLING_GREEN_ROOM', 'Classical Mappila Pattu'),
  ('stage-3', 'Stage 3 (Al-Bayan)', 'Thuluth Calligraphy Live Canvas', '108', 'UPCOMING', 'Botanical Watercolor')
ON CONFLICT (stage_id) DO NOTHING;
