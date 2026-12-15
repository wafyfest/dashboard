-- ============================================================================
-- Wafy State Arts Fest 2026 — Production Hardening & Indexing
-- Run this in your SECONDARY Supabase SQL Editor before go-live.
-- ============================================================================

-- 1. Fast Story Ring & Active Story Queries (filters out expired & hidden stories)
CREATE INDEX IF NOT EXISTS idx_stories_active_feed
  ON public.college_stories (expires_at DESC, created_at DESC)
  WHERE is_hidden = FALSE;

CREATE INDEX IF NOT EXISTS idx_stories_aff_active
  ON public.college_stories (aff_no, expires_at DESC)
  WHERE is_hidden = FALSE;

CREATE INDEX IF NOT EXISTS idx_stories_cicno_created
  ON public.college_stories (cicno, created_at DESC);

-- 2. Fast Campus Buzz Feed & Moderation Queue Queries
CREATE INDEX IF NOT EXISTS idx_buzz_public_feed
  ON public.campus_buzz (is_pinned DESC, created_at DESC)
  WHERE is_hidden = FALSE AND is_approved = TRUE;

CREATE INDEX IF NOT EXISTS idx_buzz_aff_filter
  ON public.campus_buzz (aff_no, created_at DESC)
  WHERE is_hidden = FALSE AND is_approved = TRUE;

CREATE INDEX IF NOT EXISTS idx_buzz_pending_anon
  ON public.campus_buzz (created_at ASC)
  WHERE is_anonymous = TRUE AND is_approved = FALSE AND is_hidden = FALSE;

-- 3. Fast Student Lookup by College (aff_no) & Ban Check
CREATE INDEX IF NOT EXISTS idx_students_aff_no
  ON public.students_cache (aff_no);

-- 4. Fast Poll Vote Counting
CREATE INDEX IF NOT EXISTS idx_poll_votes_poll_id
  ON public.poll_votes (poll_id);

-- 5. Hardened Atomic Stage Cheer Increment (caps single batch to 50 taps)
CREATE OR REPLACE FUNCTION public.increment_stage_cheer(
  p_aff_no TEXT,
  p_college_name TEXT,
  p_delta INT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_delta INT := p_delta;
  v_new_count BIGINT;
BEGIN
  IF v_delta > 50 THEN v_delta := 50; END IF;
  IF v_delta < 1 THEN RETURN 0; END IF;

  INSERT INTO public.stage_cheers (aff_no, college_name, cheer_count, updated_at)
  VALUES (p_aff_no, p_college_name, v_delta, NOW())
  ON CONFLICT (aff_no)
  DO UPDATE SET
    cheer_count = public.stage_cheers.cheer_count + v_delta,
    college_name = COALESCE(NULLIF(p_college_name, ''), public.stage_cheers.college_name),
    updated_at = NOW()
  RETURNING cheer_count INTO v_new_count;

  RETURN v_new_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_stage_cheer(TEXT, TEXT, INT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_story_reaction(UUID, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_buzz_like(UUID) TO anon, authenticated, service_role;
