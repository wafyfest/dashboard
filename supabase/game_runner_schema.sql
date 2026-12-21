-- ============================================================================
-- Wafy State Arts Fest 2026 — Swapna Nagari Run (Game) Schema v2
-- Supports CIC + Guest Players (Student/Teacher/Common) & Top-3 Rank Photos
-- Run this in your SECONDARY (GAME) Supabase SQL Editor.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.game_scores (
  cicno TEXT PRIMARY KEY,
  student_name TEXT NOT NULL,
  college_name TEXT NOT NULL,
  aff_no TEXT NOT NULL DEFAULT 'GUEST',
  player_type TEXT NOT NULL DEFAULT 'cic',
  photo_url TEXT,
  high_score BIGINT NOT NULL DEFAULT 0,
  words_completed INT NOT NULL DEFAULT 0,
  current_word_index INT NOT NULL DEFAULT 0,
  current_letter_index INT NOT NULL DEFAULT 0,
  total_runs INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Allow Guest players (not in students_cache) to save scores in game_scores
ALTER TABLE public.game_scores
  DROP CONSTRAINT IF EXISTS game_scores_cicno_fkey;

ALTER TABLE public.game_scores
  ADD COLUMN IF NOT EXISTS player_type TEXT NOT NULL DEFAULT 'cic';

ALTER TABLE public.game_scores
  ADD COLUMN IF NOT EXISTS photo_url TEXT;

CREATE INDEX IF NOT EXISTS idx_game_scores_leaderboard
  ON public.game_scores (high_score DESC, words_completed DESC);

CREATE OR REPLACE FUNCTION public.upsert_game_progress(
  p_cicno TEXT,
  p_student_name TEXT,
  p_college_name TEXT,
  p_aff_no TEXT,
  p_score BIGINT,
  p_words_completed INT,
  p_current_word_index INT,
  p_current_letter_index INT,
  p_player_type TEXT DEFAULT 'cic'
)
RETURNS TABLE(high_score BIGINT, words_completed INT) AS $$
BEGIN
  INSERT INTO public.game_scores (
    cicno, student_name, college_name, aff_no, player_type,
    high_score, words_completed, current_word_index, current_letter_index,
    total_runs, updated_at
  )
  VALUES (
    p_cicno, p_student_name, p_college_name, p_aff_no, COALESCE(p_player_type, 'cic'),
    GREATEST(0, p_score), GREATEST(0, p_words_completed),
    GREATEST(0, p_current_word_index), GREATEST(0, p_current_letter_index),
    1, NOW()
  )
  ON CONFLICT (cicno)
  DO UPDATE SET
    student_name = EXCLUDED.student_name,
    college_name = EXCLUDED.college_name,
    aff_no = EXCLUDED.aff_no,
    player_type = COALESCE(EXCLUDED.player_type, public.game_scores.player_type),
    high_score = GREATEST(public.game_scores.high_score, EXCLUDED.high_score),
    words_completed = GREATEST(public.game_scores.words_completed, EXCLUDED.words_completed),
    current_word_index = EXCLUDED.current_word_index,
    current_letter_index = EXCLUDED.current_letter_index,
    total_runs = public.game_scores.total_runs + 1,
    updated_at = NOW();

  RETURN QUERY
    SELECT gs.high_score, gs.words_completed
    FROM public.game_scores gs
    WHERE gs.cicno = p_cicno;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

ALTER TABLE public.game_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read game_scores" ON public.game_scores;
CREATE POLICY "Public read game_scores"
  ON public.game_scores FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.game_scores TO anon, authenticated;
GRANT ALL ON public.game_scores TO service_role;
GRANT EXECUTE ON FUNCTION public.upsert_game_progress(TEXT, TEXT, TEXT, TEXT, BIGINT, INT, INT, INT, TEXT) TO anon, authenticated, service_role;
