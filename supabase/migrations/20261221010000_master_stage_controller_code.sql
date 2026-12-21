-- Master Stage Controller access code on fest_settings (allows managing all stages)
ALTER TABLE public.fest_settings
  ADD COLUMN IF NOT EXISTS master_stage_access_code TEXT;

UPDATE public.fest_settings
SET master_stage_access_code = 'MASTER-' || UPPER(SUBSTRING(MD5(COALESCE(id::text, '1') || 'master-stage-controller') FROM 1 FOR 4))
WHERE master_stage_access_code IS NULL OR BTRIM(master_stage_access_code) = '';
