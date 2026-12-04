-- Migration: 20261202010000_add_hide_supervisor_to_topics.sql
-- Description: Add independent hide_supervisor flag to public.topics, update RLS, and hide all existing topics from both college and supervisor

-- 1. Add independent hide_supervisor column
ALTER TABLE public.topics
  ADD COLUMN IF NOT EXISTS hide_supervisor BOOLEAN DEFAULT false NOT NULL;

CREATE INDEX IF NOT EXISTS idx_topics_hide_supervisor
  ON public.topics (hide_supervisor);

-- 2. Update non-admin SELECT policy so college (hide) and supervisor (hide_supervisor) are independent
DROP POLICY IF EXISTS "topics_public_select" ON public.topics;
CREATE POLICY "topics_public_select"
  ON public.topics
  FOR SELECT
  TO authenticated, anon
  USING (
    outing_time <= now()
    AND (closing_time IS NULL OR closing_time > now())
    AND (
      CASE
        WHEN EXISTS (
          SELECT 1 FROM public.profiles
          WHERE profiles.id = auth.uid()
            AND profiles.role = 'supervisor'
        ) THEN hide_supervisor = false
        ELSE hide = false
      END
    )
  );

-- 3. Hide all existing topics (including already-released ones) from both college and supervisor
UPDATE public.topics
SET hide = true,
    hide_supervisor = true;
