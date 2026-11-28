-- ====================================================================
-- Migration: 20261128235000_add_admin_remarks_to_replacements.sql
-- Description: Add admin_remarks, reviewed_by, and updated_at to replacements table
-- ====================================================================

ALTER TABLE public.replacements
ADD COLUMN IF NOT EXISTS admin_remarks TEXT,
ADD COLUMN IF NOT EXISTS reviewed_by UUID,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

COMMENT ON COLUMN public.replacements.admin_remarks IS 'Administrative remarks/notes entered when reviewing replacement requests';
COMMENT ON COLUMN public.replacements.reviewed_by IS 'Auth UID of the admin who approved or rejected the replacement request';
COMMENT ON COLUMN public.replacements.updated_at IS 'Timestamp of when the replacement request was reviewed or updated';
