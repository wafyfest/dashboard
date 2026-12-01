-- Migration: 20261201000000_add_status_override_to_schedules.sql
-- Description: Add status_override boolean to schedules so statuses update automatically by time unless manually overridden

ALTER TABLE public.schedules
ADD COLUMN IF NOT EXISTS status_override BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.schedules.status_override IS 'When true, schedule status is manually overridden and does not auto-transition based on starting/ending timestamps';
