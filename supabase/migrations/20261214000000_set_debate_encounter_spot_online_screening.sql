-- ============================================================================
-- Migration: 20261214000000_set_debate_encounter_spot_online_screening.sql
-- Description:
--   Marks Debate (TN029, AN058), Encounter (AN059), and Spot Translation (A-M)
--   Aliya (AN060) as online screening events (`is_screening = true`).
--   Note: Link submission is not required for these events (handled in app).
-- ============================================================================

BEGIN;

UPDATE public.events
SET is_screening = true
WHERE UPPER(TRIM(item_code)) IN (
  'TN029', -- Debate Malayalam (Thamheediyya)
  'AN058', -- Debate Malayalam (Aliya)
  'AN059', -- Encounter (Aliya)
  'AN060'  -- Spot Translation (A-M) (Aliya)
);

COMMIT;
