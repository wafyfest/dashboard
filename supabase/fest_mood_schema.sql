-- ============================================================================
-- Wafy State Arts Fest 2026 — "Fest Mood" Secondary Supabase Schema
-- Run this complete script in your SECONDARY Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Lightweight Student Cache (~2,000 rows exported from Main Supabase)
CREATE TABLE IF NOT EXISTS public.students_cache (
  cicno TEXT PRIMARY KEY,
  student_name TEXT NOT NULL,
  college_name TEXT NOT NULL,
  aff_no TEXT NOT NULL,
  drive_file_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_students_cache_aff_no
  ON public.students_cache (aff_no);

-- 2. Auto-Expiring 24-Hour College Stories
CREATE TABLE IF NOT EXISTS public.college_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cicno TEXT NOT NULL REFERENCES public.students_cache(cicno) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  college_name TEXT NOT NULL,
  aff_no TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'text')),
  image_url TEXT,
  storage_path TEXT,
  caption_or_text TEXT,
  bg_gradient TEXT,
  reactions_fire INT NOT NULL DEFAULT 0,
  reactions_clap INT NOT NULL DEFAULT 0,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

CREATE INDEX IF NOT EXISTS idx_college_stories_expires_at
  ON public.college_stories (expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_college_stories_aff_no_active
  ON public.college_stories (aff_no, expires_at DESC)
  WHERE is_hidden = FALSE;

CREATE INDEX IF NOT EXISTS idx_college_stories_cicno_created
  ON public.college_stories (cicno, created_at DESC);

-- 3. Campus Buzz (Text-Only Shoutouts — Zero Storage Cost)
CREATE TABLE IF NOT EXISTS public.campus_buzz (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cicno TEXT NOT NULL REFERENCES public.students_cache(cicno) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  college_name TEXT NOT NULL,
  aff_no TEXT NOT NULL,
  content TEXT NOT NULL CHECK (char_length(content) <= 180),
  likes_count INT NOT NULL DEFAULT 0,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_campus_buzz_created_at
  ON public.campus_buzz (created_at DESC)
  WHERE is_hidden = FALSE;

CREATE INDEX IF NOT EXISTS idx_campus_buzz_aff_no
  ON public.campus_buzz (aff_no, created_at DESC)
  WHERE is_hidden = FALSE;

CREATE INDEX IF NOT EXISTS idx_campus_buzz_likes
  ON public.campus_buzz (likes_count DESC, created_at DESC)
  WHERE is_hidden = FALSE;

-- 4. Live Match Prediction & Stage Polls
CREATE TABLE IF NOT EXISTS public.fest_polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.poll_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.fest_polls(id) ON DELETE CASCADE,
  cicno TEXT NOT NULL REFERENCES public.students_cache(cicno) ON DELETE CASCADE,
  option_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (poll_id, cicno)
);

CREATE INDEX IF NOT EXISTS idx_poll_votes_poll_id
  ON public.poll_votes (poll_id);

-- 5. Live Stage Cheers (Batched College Hype Counter)
CREATE TABLE IF NOT EXISTS public.stage_cheers (
  aff_no TEXT PRIMARY KEY,
  college_name TEXT NOT NULL,
  cheer_count BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Atomic RPC Helpers (Prevent Race Conditions Under High Concurrency)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.increment_stage_cheer(
  p_aff_no TEXT,
  p_college_name TEXT,
  p_delta INT
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_count BIGINT;
BEGIN
  INSERT INTO public.stage_cheers (aff_no, college_name, cheer_count, updated_at)
  VALUES (p_aff_no, p_college_name, GREATEST(0, p_delta), NOW())
  ON CONFLICT (aff_no)
  DO UPDATE SET
    cheer_count = public.stage_cheers.cheer_count + GREATEST(0, p_delta),
    college_name = COALESCE(NULLIF(p_college_name, ''), public.stage_cheers.college_name),
    updated_at = NOW()
  RETURNING cheer_count INTO v_new_count;

  RETURN v_new_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_story_reaction(
  p_story_id UUID,
  p_type TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF p_type = 'fire' THEN
    UPDATE public.college_stories
    SET reactions_fire = reactions_fire + 1
    WHERE id = p_story_id AND is_hidden = FALSE;
  ELSIF p_type = 'clap' THEN
    UPDATE public.college_stories
    SET reactions_clap = reactions_clap + 1
    WHERE id = p_story_id AND is_hidden = FALSE;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_buzz_like(
  p_buzz_id UUID
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_likes INT;
BEGIN
  UPDATE public.campus_buzz
  SET likes_count = likes_count + 1
  WHERE id = p_buzz_id AND is_hidden = FALSE
  RETURNING likes_count INTO v_likes;

  RETURN COALESCE(v_likes, 0);
END;
$$;

-- ============================================================================
-- Row Level Security (RLS) Policies
-- ============================================================================

ALTER TABLE public.students_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_buzz ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fest_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stage_cheers ENABLE ROW LEVEL SECURITY;

-- Public Read Policies (Writes are handled strictly via Server API Routes using Service Role)
DROP POLICY IF EXISTS "Public read students_cache" ON public.students_cache;
CREATE POLICY "Public read students_cache"
  ON public.students_cache FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read active college_stories" ON public.college_stories;
CREATE POLICY "Public read active college_stories"
  ON public.college_stories FOR SELECT
  TO anon, authenticated
  USING (is_hidden = FALSE AND expires_at > NOW());

DROP POLICY IF EXISTS "Public read visible campus_buzz" ON public.campus_buzz;
CREATE POLICY "Public read visible campus_buzz"
  ON public.campus_buzz FOR SELECT
  TO anon, authenticated
  USING (is_hidden = FALSE);

DROP POLICY IF EXISTS "Public read active fest_polls" ON public.fest_polls;
CREATE POLICY "Public read active fest_polls"
  ON public.fest_polls FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read poll_votes" ON public.poll_votes;
CREATE POLICY "Public read poll_votes"
  ON public.poll_votes FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read stage_cheers" ON public.stage_cheers;
CREATE POLICY "Public read stage_cheers"
  ON public.stage_cheers FOR SELECT
  TO anon, authenticated
  USING (true);

-- Explicit Role Grants (Required by Supabase PostgREST for service_role & anon)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_stage_cheer(TEXT, TEXT, INT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_story_reaction(UUID, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_buzz_like(UUID) TO anon, authenticated, service_role;

-- ============================================================================
-- Storage Bucket: fest-stories (Public Read, Service-Role Write/Delete)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'fest-stories',
  'fest-stories',
  TRUE,
  524288, -- 512 KB hard cap per compressed WebP story
  ARRAY['image/webp', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = TRUE,
  file_size_limit = 524288;

DROP POLICY IF EXISTS "Public read fest-stories" ON storage.objects;
CREATE POLICY "Public read fest-stories"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'fest-stories');

DROP POLICY IF EXISTS "Service role insert fest-stories" ON storage.objects;
CREATE POLICY "Service role insert fest-stories"
  ON storage.objects FOR INSERT
  TO service_role
  WITH CHECK (bucket_id = 'fest-stories');

DROP POLICY IF EXISTS "Service role delete fest-stories" ON storage.objects;
CREATE POLICY "Service role delete fest-stories"
  ON storage.objects FOR DELETE
  TO service_role
  USING (bucket_id = 'fest-stories');
