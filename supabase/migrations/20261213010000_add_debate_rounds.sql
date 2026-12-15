-- Add 2-round support for Debate events (Round 1 & Round 2 separate attendance, qualification, and code letters)

ALTER TABLE public.code_letters
  ADD COLUMN IF NOT EXISTS round integer NOT NULL DEFAULT 1;

-- Replace any existing unique constraint on code_letters with (item_id, round, chest_no)
DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public' AND t.relname = 'code_letters' AND c.contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE public.code_letters DROP CONSTRAINT IF EXISTS %I', con_name);
  END LOOP;
END $$;

ALTER TABLE public.code_letters
  ADD CONSTRAINT code_letters_item_round_chest_unique UNIQUE (item_id, round, chest_no);

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS round2_qualified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS round2_attendance_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS round2_attendance_marked_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS round2_code_letter text NULL;

ALTER TABLE public.late_registrations
  ADD COLUMN IF NOT EXISTS round2_qualified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS round2_attendance_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS round2_attendance_marked_at timestamptz NULL;

NOTIFY pgrst, 'reload schema';
