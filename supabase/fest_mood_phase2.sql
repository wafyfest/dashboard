-- ============================================================================
-- Wafy State Arts Fest 2026 — Fest Mood Phase 2 Upgrade
-- Run this in your SECONDARY Supabase SQL Editor.
-- ============================================================================

-- 1. Add Performer & Daily Check-In Streak columns to students_cache
ALTER TABLE public.students_cache
  ADD COLUMN IF NOT EXISTS is_performer BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS streak_days INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_active_date DATE;

-- 2. Daily Check-In Streak RPC (atomic, 1 write per student per day)
CREATE OR REPLACE FUNCTION public.touch_student_streak(
  p_cicno TEXT
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE;
  v_last DATE;
  v_streak INT;
BEGIN
  SELECT last_active_date, streak_days
  INTO v_last, v_streak
  FROM public.students_cache
  WHERE cicno = p_cicno;

  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  IF v_last = v_today THEN
    RETURN COALESCE(v_streak, 1);
  ELSIF v_last = (v_today - 1) THEN
    v_streak := COALESCE(v_streak, 0) + 1;
  ELSE
    v_streak := 1;
  END IF;

  UPDATE public.students_cache
  SET streak_days = v_streak,
      last_active_date = v_today
  WHERE cicno = p_cicno;

  RETURN v_streak;
END;
$$;

GRANT EXECUTE ON FUNCTION public.touch_student_streak(TEXT) TO anon, authenticated, service_role;
