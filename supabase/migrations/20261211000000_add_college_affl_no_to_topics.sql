-- Migration: 20261211000000_add_college_affl_no_to_topics.sql
-- Description: Allow per-college topic prompts on public.topics (NULL = all colleges, affl_no = specific college)

-- 1. Add nullable college_affl_no column referencing colleges(affl_no)
ALTER TABLE public.topics
  ADD COLUMN IF NOT EXISTS college_affl_no INT REFERENCES public.colleges(affl_no) ON DELETE CASCADE;

-- 2. Indexes for per-college and per-event lookups
CREATE INDEX IF NOT EXISTS idx_topics_college_affl_no ON public.topics (college_affl_no);
CREATE INDEX IF NOT EXISTS idx_topics_college_item ON public.topics (college_affl_no, item_id);

-- 3. Update RLS policy so colleges only read global topics or topics assigned to their college_affl_no
DROP POLICY IF EXISTS "topics_public_select" ON public.topics;

CREATE POLICY "topics_public_select"
  ON public.topics
  FOR SELECT
  TO authenticated, anon
  USING (
    hide = false
    AND outing_time <= now()
    AND (closing_time IS NULL OR closing_time > now())
    AND (
      college_affl_no IS NULL
      OR college_affl_no = (
        SELECT p.college_affl_no
        FROM public.profiles p
        WHERE p.id = auth.uid()
      )
    )
  );
