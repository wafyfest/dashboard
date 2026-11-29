-- Migration: Add fine_payment_blocked column to fest_settings
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'fest_settings' AND column_name = 'fine_payment_blocked'
  ) THEN
    ALTER TABLE public.fest_settings ADD COLUMN fine_payment_blocked BOOLEAN NOT NULL DEFAULT true;
  END IF;
END $$;

UPDATE public.fest_settings
SET fine_payment_blocked = true
WHERE id = 1;

NOTIFY pgrst, 'reload schema';
