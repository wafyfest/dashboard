-- ====================================================================
-- Migration: 20261207020000_add_appeal_locked_to_fest_settings.sql
-- Description: Add appeal_locked boolean toggle to fest_settings and
--              enforce it in appeals INSERT RLS policy for colleges.
-- ====================================================================

ALTER TABLE public.fest_settings
ADD COLUMN IF NOT EXISTS appeal_locked BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.fest_settings.appeal_locked IS 'Global lock switch for appeal applications; when true, colleges cannot submit new appeals until unlocked.';

DROP POLICY IF EXISTS "appeals_insert_scoped" ON public.appeals;
CREATE POLICY "appeals_insert_scoped"
  ON public.appeals FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT public.auth_user_role()) = 'admin'::user_role
    OR (
      (SELECT public.auth_user_role()) = 'college'::user_role
      AND college_affl_no = (SELECT public.auth_user_affl_no())
      AND NOT EXISTS (SELECT 1 FROM public.fest_settings WHERE appeal_locked = true)
    )
  );

NOTIFY pgrst, 'reload schema';
