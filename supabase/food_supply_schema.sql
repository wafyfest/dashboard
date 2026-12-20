-- ============================================================================
-- Wafy State Arts Fest 2026 — Food Supply & Meal Tracking Schema
-- Run this in your FIRST (MAIN) Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Meal Serving Tracker (Idempotent per fest_date + meal_type + cic_no)
CREATE TABLE IF NOT EXISTS public.food_servings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fest_date DATE NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'evening_tea', 'dinner')),
  cic_no TEXT NOT NULL,
  student_id UUID,
  student_name TEXT NOT NULL,
  college_affl_no INT NOT NULL,
  served BOOLEAN NOT NULL DEFAULT TRUE,
  served_by TEXT,
  served_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (fest_date, meal_type, cic_no)
);

-- 2. Day-2 Stay-Over Colleges (Distant colleges whose Day-1-only students stay for Day 2 food)
CREATE TABLE IF NOT EXISTS public.food_day2_stayover_colleges (
  affl_no INT PRIMARY KEY,
  include_day1_students BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Performance Indexes for Fast Day/Meal Queries & Zero DB Bottlenecks
CREATE INDEX IF NOT EXISTS idx_food_servings_date_meal_col
  ON public.food_servings (fest_date, meal_type, college_affl_no);

CREATE INDEX IF NOT EXISTS idx_food_servings_cic_date_meal
  ON public.food_servings (cic_no, fest_date, meal_type);

CREATE INDEX IF NOT EXISTS idx_schedules_starting
  ON public.schedules (starting);

CREATE INDEX IF NOT EXISTS idx_registrations_item_id
  ON public.registrations (item_id);

CREATE INDEX IF NOT EXISTS idx_registrations_cic_no
  ON public.registrations (cic_no);

CREATE INDEX IF NOT EXISTS idx_registrations_chest_no
  ON public.registrations (chest_no);

CREATE INDEX IF NOT EXISTS idx_students_cic_no
  ON public.students (cic_no);

CREATE INDEX IF NOT EXISTS idx_students_college_affl_no
  ON public.students (college_affl_no);

-- 4. Row Level Security & Grants
ALTER TABLE public.food_servings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.food_day2_stayover_colleges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read food_servings" ON public.food_servings;
CREATE POLICY "Authenticated read food_servings"
  ON public.food_servings FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated write food_servings" ON public.food_servings;
CREATE POLICY "Authenticated write food_servings"
  ON public.food_servings FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated read food_day2_stayover_colleges" ON public.food_day2_stayover_colleges;
CREATE POLICY "Authenticated read food_day2_stayover_colleges"
  ON public.food_day2_stayover_colleges FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated write food_day2_stayover_colleges" ON public.food_day2_stayover_colleges;
CREATE POLICY "Authenticated write food_day2_stayover_colleges"
  ON public.food_day2_stayover_colleges FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_servings TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.food_day2_stayover_colleges TO authenticated, service_role;
