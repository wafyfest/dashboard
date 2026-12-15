-- Add stage attendance tracking columns to registrations and late_registrations
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS attendance_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS attendance_marked_at timestamptz NULL;

ALTER TABLE public.late_registrations
  ADD COLUMN IF NOT EXISTS attendance_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS attendance_marked_at timestamptz NULL;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
