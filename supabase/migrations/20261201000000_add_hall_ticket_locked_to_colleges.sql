-- ====================================================================
-- Migration: 20261201000000_add_hall_ticket_locked_to_colleges.sql
-- Description: Add per-college hall_ticket_locked boolean column to colleges
-- ====================================================================

ALTER TABLE public.colleges
ADD COLUMN IF NOT EXISTS hall_ticket_locked BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.colleges.hall_ticket_locked IS 'Per-college lock switch for hall ticket PDF downloads when global hall_ticket_download_enabled is true';

-- Audit log trigger for per-college hall ticket lock changes
CREATE OR REPLACE FUNCTION public.fn_audit_college_hall_ticket_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_role TEXT := 'admin';
BEGIN
  IF (OLD.hall_ticket_locked IS DISTINCT FROM NEW.hall_ticket_locked) THEN
    BEGIN
      v_actor_role := COALESCE(NULLIF(current_setting('app.actor_role', true), ''), 'admin');
    EXCEPTION WHEN OTHERS THEN
      v_actor_role := 'admin';
    END;

    INSERT INTO public.system_audit_logs (
      action_type, category, severity, actor_role, actor_name,
      college_affl_no, description, details
    ) VALUES (
      CASE WHEN NEW.hall_ticket_locked THEN 'HALL_TICKET_LOCKED' ELSE 'HALL_TICKET_UNLOCKED' END,
      'LOCKS',
      CASE WHEN NEW.hall_ticket_locked THEN 'warning' ELSE 'info' END,
      v_actor_role,
      'Admin',
      NEW.affl_no,
      'Hall ticket downloads ' || (CASE WHEN NEW.hall_ticket_locked THEN 'LOCKED for ' ELSE 'UNLOCKED for ' END) || NEW.name || ' (#' || NEW.affl_no || ')',
      jsonb_build_object('hall_ticket_locked', NEW.hall_ticket_locked, 'college_affl_no', NEW.affl_no)
    );
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Hall ticket lock audit trigger exception: %', SQLERRM;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_college_hall_ticket_lock ON public.colleges;
CREATE TRIGGER trg_audit_college_hall_ticket_lock
  AFTER UPDATE OF hall_ticket_locked ON public.colleges
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_audit_college_hall_ticket_lock();
