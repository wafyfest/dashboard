-- ====================================================================
-- Migration: 20261129000003_add_extended_mode_locks_to_fest_settings.sql
-- Description: Add screening, general, and special mode locks to fest_settings
-- ====================================================================

ALTER TABLE public.fest_settings
ADD COLUMN IF NOT EXISTS replacement_locked_screening BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS replacement_locked_general BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS replacement_locked_special BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.fest_settings.replacement_locked_screening IS 'Lock switch for participant replacements in Screening events.';
COMMENT ON COLUMN public.fest_settings.replacement_locked_general IS 'Lock switch for participant replacements in General events.';
COMMENT ON COLUMN public.fest_settings.replacement_locked_special IS 'Lock switch for participant replacements in Special events.';
