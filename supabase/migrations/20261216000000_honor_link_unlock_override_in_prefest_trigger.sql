-- Migration: 20261216000000_honor_link_unlock_override_in_prefest_trigger.sql
-- Description: Allow explicit college link unlock override (entry_locks.is_link_open = true)
--              to bypass category-level prefest_registration_settings submission window checks.

CREATE OR REPLACE FUNCTION public.validate_prefest_submission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_role public.user_role;
  v_reg RECORD;
  v_settings RECORD;
  v_event RECORD;
  v_is_link_open BOOLEAN;
BEGIN
  -- 1. Fetch and verify parent registration
  SELECT * INTO v_reg FROM public.prefest_registrations WHERE id = NEW.registration_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated pre-fest registration does not exist.' USING ERRCODE = '23503';
  END IF;

  -- Populate consistent foreign keys
  NEW.college_id := v_reg.college_id;
  NEW.college_affl_no := v_reg.college_affl_no;
  NEW.event_id := v_reg.event_id;

  -- Fetch associated event
  SELECT * INTO v_event FROM public.events
  WHERE id::text = v_reg.event_id::text OR item_id::text = v_reg.event_id::text
  LIMIT 1;

  -- 2. Dedicated Link Lock validation
  BEGIN
    v_role := (SELECT public.auth_user_role());
  EXCEPTION WHEN OTHERS THEN
    v_role := NULL;
  END;

  IF v_role IS DISTINCT FROM 'admin'::public.user_role THEN
    IF v_event.item_id IS NOT NULL THEN
      SELECT is_link_open INTO v_is_link_open
      FROM public.entry_locks
      WHERE item_id = v_event.item_id AND college_affl_no = v_reg.college_affl_no;
    ELSE
      v_is_link_open := NULL;
    END IF;

    -- If college has an explicit link lockout
    IF v_is_link_open = false THEN
      RAISE EXCEPTION 'Link submission for event % is locked for your college.', COALESCE(v_event.item_code, v_reg.event_id::text)
        USING ERRCODE = '23514';
    END IF;

    -- If event link is locked globally and college does not have an explicit unlock override
    IF v_event.id IS NOT NULL AND COALESCE(v_event.is_link_locked, false) = true AND COALESCE(v_is_link_open, false) = false THEN
      RAISE EXCEPTION 'Link submission for event % is locked by administration.', COALESCE(v_event.item_code, v_reg.event_id::text)
        USING ERRCODE = '23514';
    END IF;

    -- Validate Category-level YouTube submission settings unless explicitly unlocked for this college
    IF COALESCE(v_is_link_open, false) = false THEN
      SELECT * INTO v_settings FROM public.prefest_registration_settings WHERE event_type = v_reg.event_type;
      IF NOT FOUND OR NOT v_settings.youtube_submission_enabled THEN
        RAISE EXCEPTION 'YouTube submissions for % events are currently disabled.', v_reg.event_type
          USING ERRCODE = '23514';
      END IF;

      IF v_settings.youtube_submission_opens_at IS NOT NULL AND now() < v_settings.youtube_submission_opens_at THEN
        RAISE EXCEPTION 'YouTube submissions for % events have not opened yet.', v_reg.event_type
          USING ERRCODE = '23514';
      END IF;

      IF v_settings.youtube_submission_closes_at IS NOT NULL AND now() > v_settings.youtube_submission_closes_at THEN
        RAISE EXCEPTION 'YouTube submission deadline for % events has expired.', v_reg.event_type
          USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;
