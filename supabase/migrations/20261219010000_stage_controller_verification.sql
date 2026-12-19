-- Per-stage controller verification: access_code per stage + optional stage_number lock per profile
ALTER TABLE public.stages
  ADD COLUMN IF NOT EXISTS access_code TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS stage_number INTEGER;

-- Populate deterministic default access codes for existing stages that don't have one yet
UPDATE public.stages
SET access_code = 'STG' || stage_number::text || '-' || UPPER(SUBSTRING(MD5(id::text || stage_number::text) FROM 1 FOR 4))
WHERE access_code IS NULL OR BTRIM(access_code) = '';
