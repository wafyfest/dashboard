-- ====================================================================
-- Migration: 20261129000002_add_replacement_settings_to_fest_settings.sql
-- Description: Add replacement fee amount and mode-specific lock controls to fest_settings
-- ====================================================================

ALTER TABLE public.fest_settings
ADD COLUMN IF NOT EXISTS replacement_fee NUMERIC NOT NULL DEFAULT 200,
ADD COLUMN IF NOT EXISTS replacement_locked BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS replacement_locked_onstage BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS replacement_locked_offstage BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS replacement_locked_submission BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.fest_settings.replacement_fee IS 'Mandatory fee in INR required before submitting an emergency participant replacement. Set to 0 for free.';
COMMENT ON COLUMN public.fest_settings.replacement_locked IS 'Global universal lock switch for participant replacements across all events.';
COMMENT ON COLUMN public.fest_settings.replacement_locked_onstage IS 'Lock switch for participant replacements in On-Stage events.';
COMMENT ON COLUMN public.fest_settings.replacement_locked_offstage IS 'Lock switch for participant replacements in Off-Stage events.';
COMMENT ON COLUMN public.fest_settings.replacement_locked_submission IS 'Lock switch for participant replacements in Submission / Pre-Fest events.';
