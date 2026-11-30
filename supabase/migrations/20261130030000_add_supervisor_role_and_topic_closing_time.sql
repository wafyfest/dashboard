-- Migration: 20261130020000_add_supervisor_role_and_topic_closing_time.sql
-- Description: Add 'supervisor' to user_role enum, add optional closing_time to topics, and update topics RLS policy

-- 1. Add 'supervisor' role to public.user_role enum
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'supervisor';
  END IF;
END $$;

-- 2. Add optional closing_time column to public.topics for time-bounded visibility
ALTER TABLE public.topics ADD COLUMN IF NOT EXISTS closing_time TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_topics_closing_time ON public.topics (closing_time);

-- 3. Update public/non-admin SELECT policy to respect closing_time
DROP POLICY IF EXISTS "topics_public_select" ON public.topics;
CREATE POLICY "topics_public_select"
  ON public.topics
  FOR SELECT
  TO authenticated, anon
  USING (
    hide = false
    AND outing_time <= now()
    AND (closing_time IS NULL OR closing_time > now())
  );
