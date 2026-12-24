-- ============================================================================
-- Migration: 20261224000000_volunteer_categories_and_quotas.sql
-- Description: Volunteer categories, college-wise category quotas, place &
--              category_id on volunteers (Main Supabase DB) — No T-shirt fields
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Volunteer Categories (managed by Admin in Volunteering Settings)
CREATE TABLE IF NOT EXISTS public.volunteer_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  needed_count INTEGER NOT NULL DEFAULT 1 CHECK (needed_count >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure requires_tshirt is removed if previously created
ALTER TABLE public.volunteer_categories
  DROP COLUMN IF EXISTS requires_tshirt;

-- 2. College-Wise Volunteer Category Quotas (assigned by Admin to AL-5/AL-6 colleges)
CREATE TABLE IF NOT EXISTS public.volunteer_college_quotas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_affl_no INTEGER NOT NULL REFERENCES public.colleges(affl_no) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.volunteer_categories(id) ON DELETE CASCADE,
  assigned_count INTEGER NOT NULL DEFAULT 1 CHECK (assigned_count >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_volunteer_college_category UNIQUE (college_affl_no, category_id)
);

-- 3. Extend existing public.volunteers table & drop tshirt_size
ALTER TABLE public.volunteers
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.volunteer_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS place TEXT;

ALTER TABLE public.volunteers
  DROP COLUMN IF EXISTS tshirt_size;

-- 4. Performance Indexes (Zero full-table scans)
CREATE INDEX IF NOT EXISTS idx_volunteer_quotas_college
  ON public.volunteer_college_quotas (college_affl_no);

CREATE INDEX IF NOT EXISTS idx_volunteer_quotas_category
  ON public.volunteer_college_quotas (category_id);

CREATE INDEX IF NOT EXISTS idx_volunteers_college_category
  ON public.volunteers (college_affl_no, category_id);

CREATE INDEX IF NOT EXISTS idx_volunteers_category_id
  ON public.volunteers (category_id);

-- 5. Row Level Security & Grants
ALTER TABLE public.volunteer_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.volunteer_college_quotas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "volunteer_categories_select" ON public.volunteer_categories;
CREATE POLICY "volunteer_categories_select"
  ON public.volunteer_categories FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "volunteer_categories_admin_write" ON public.volunteer_categories;
CREATE POLICY "volunteer_categories_admin_write"
  ON public.volunteer_categories FOR ALL
  TO authenticated
  USING ((SELECT public.auth_user_role()) IN ('admin'::user_role, 'convenor'::user_role))
  WITH CHECK ((SELECT public.auth_user_role()) IN ('admin'::user_role, 'convenor'::user_role));

DROP POLICY IF EXISTS "volunteer_college_quotas_select" ON public.volunteer_college_quotas;
CREATE POLICY "volunteer_college_quotas_select"
  ON public.volunteer_college_quotas FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "volunteer_college_quotas_admin_write" ON public.volunteer_college_quotas;
CREATE POLICY "volunteer_college_quotas_admin_write"
  ON public.volunteer_college_quotas FOR ALL
  TO authenticated
  USING ((SELECT public.auth_user_role()) IN ('admin'::user_role, 'convenor'::user_role))
  WITH CHECK ((SELECT public.auth_user_role()) IN ('admin'::user_role, 'convenor'::user_role));

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.volunteer_categories TO authenticated;
GRANT ALL ON public.volunteer_categories TO service_role;
GRANT SELECT ON public.volunteer_college_quotas TO authenticated;
GRANT ALL ON public.volunteer_college_quotas TO service_role;
