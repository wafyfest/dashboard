-- Migration: 20261130020000_add_schedule_locked_to_fest_settings.sql
-- Description: Add schedule_locked boolean toggle to fest_settings (locked by default for non-admins until unlocked)

ALTER TABLE public.fest_settings
ADD COLUMN IF NOT EXISTS schedule_locked BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.fest_settings.schedule_locked IS 'When true, stage schedules are locked/hidden for colleges & students and visible only to admins';
