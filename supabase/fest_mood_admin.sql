-- ============================================================================
-- Wafy State Arts Fest 2026 — Fest Mood Admin Control Center SQL
-- Run this in your SECONDARY Supabase SQL Editor.
-- ============================================================================

-- 1. Dynamic settings table (max_daily_stories, pinned_prompt, fest_mood_enabled)
CREATE TABLE IF NOT EXISTS public.fest_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.fest_settings (key, value) VALUES
  ('max_daily_stories', '5'),
  ('pinned_prompt', 'Drop your best 5-word hype for your college! 🔥'),
  ('fest_mood_enabled', 'true')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.fest_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read fest_settings" ON public.fest_settings;
CREATE POLICY "Public read fest_settings"
  ON public.fest_settings FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.fest_settings TO anon, authenticated;
GRANT ALL PRIVILEGES ON public.fest_settings TO service_role;

-- 2. Optional ban flag, pinned buzz flag, and featured story flag
ALTER TABLE public.students_cache ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT FALSE;
ALTER TABLE public.campus_buzz ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE;
ALTER TABLE public.college_stories ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE;
