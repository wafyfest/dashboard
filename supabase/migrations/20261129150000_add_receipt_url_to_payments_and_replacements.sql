-- Migration: Add receipt_url to replacements and college_payments
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'replacements' AND column_name = 'receipt_url'
  ) THEN
    ALTER TABLE public.replacements ADD COLUMN receipt_url TEXT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'college_payments' AND column_name = 'receipt_url'
  ) THEN
    ALTER TABLE public.college_payments ADD COLUMN receipt_url TEXT NULL;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
