-- Festival-level Notable Stars & Individual Champion Titles
CREATE TABLE IF NOT EXISTS public.notable_stars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  award_key TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'auto',
  chest_no TEXT,
  cic_no TEXT,
  student_name TEXT,
  college_affl_no INTEGER,
  college_name TEXT,
  points INTEGER DEFAULT 0,
  published BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.notable_stars ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published notable_stars" ON public.notable_stars;
CREATE POLICY "Public read published notable_stars"
  ON public.notable_stars
  FOR SELECT
  USING (published = true);
