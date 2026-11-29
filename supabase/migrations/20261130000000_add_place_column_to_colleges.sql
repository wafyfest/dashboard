-- Add place column to colleges for full backward compatibility
ALTER TABLE public.colleges ADD COLUMN IF NOT EXISTS place TEXT;
