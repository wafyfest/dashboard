-- ============================================================================
-- Migration: 20261214000000_set_debate_encounter_spot_online_screening.sql
-- Description:
--   Marks Debate Malayalam (TN029, AN058) as online screening events
--   (`is_screening = true`). Encounter (AN059) and Spot Translation (AN060)
--   are already marked as screening events.
-- ============================================================================

BEGIN;

UPDATE public.events
SET is_screening = true
WHERE UPPER(TRIM(item_code)) IN (
  'TN029', -- Debate Malayalam (Thamheediyya)
  'AN058'  -- Debate Malayalam (Aliya)
);

COMMIT;
