-- Migration: 20261201000000_supervisor_codes_and_attendance.sql
-- Description: Create supervisor_codes (23 college-assigned supervisors) and supervisor_attendance (per-student presence)

-- 1. Supervisor Codes Table
CREATE TABLE IF NOT EXISTS public.supervisor_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  cic_no TEXT NOT NULL,
  supervisor_name TEXT NOT NULL,
  college_affl_no INT NOT NULL REFERENCES public.colleges(affl_no) ON DELETE CASCADE,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_supervisor_codes_code ON public.supervisor_codes (code);
CREATE INDEX IF NOT EXISTS idx_supervisor_codes_college ON public.supervisor_codes (college_affl_no);

-- 2. Per-Student Attendance Table for Supervisors
CREATE TABLE IF NOT EXISTS public.supervisor_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_affl_no INT NOT NULL REFERENCES public.colleges(affl_no) ON DELETE CASCADE,
  item_id INT NOT NULL REFERENCES public.events(item_id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  chest_no TEXT,
  cic_no TEXT,
  is_present BOOLEAN DEFAULT false NOT NULL,
  marked_by_code TEXT,
  marked_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE (college_affl_no, item_id, registration_id)
);

CREATE INDEX IF NOT EXISTS idx_supervisor_attendance_college_item
  ON public.supervisor_attendance (college_affl_no, item_id);
CREATE INDEX IF NOT EXISTS idx_supervisor_attendance_present
  ON public.supervisor_attendance (college_affl_no, item_id, is_present);

-- 3. Enable RLS
ALTER TABLE public.supervisor_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supervisor_attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "supervisor_codes_admin_all" ON public.supervisor_codes;
CREATE POLICY "supervisor_codes_admin_all"
  ON public.supervisor_codes
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'convenor')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'convenor')
    )
  );

DROP POLICY IF EXISTS "supervisor_attendance_admin_all" ON public.supervisor_attendance;
CREATE POLICY "supervisor_attendance_admin_all"
  ON public.supervisor_attendance
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'convenor')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('admin', 'convenor')
    )
  );

-- 4. Seed the 23 Assigned Supervisors (FSV01 - FSV23)
INSERT INTO public.supervisor_codes (code, cic_no, supervisor_name, college_affl_no, is_active)
VALUES
  ('FSV01', '16418', 'ABDUL FATHAH PP', 117, true),
  ('FSV02', '14064', 'ALFAS PM', 51, true),
  ('FSV03', '17197', 'MUHEMMAD RAZI', 47, true),
  ('FSV04', '17042', 'ABUBAKAR MOIDEEN A P', 76, true),
  ('FSV05', '15211', 'ABDURAHEMAN', 17, true),
  ('FSV06', '16755', 'MUHAMMED SALIH VK', 4, true),
  ('FSV07', '13113', 'RAMEEZ ASHRAF', 131, true),
  ('FSV08', '13680', 'MOHAMMED SHAHAL OT', 11, true),
  ('FSV09', '16490', 'MOHAMED JASIM K', 126, true),
  ('FSV10', '13697', 'MUHAMMED NASIL KP', 129, true),
  ('FSV11', '13758', 'UNAIS', 127, true),
  ('FSV12', '14678', 'JASIR AJNAS', 1, true),
  ('FSV13', '17040', 'ABDULLA ABOOBACKER', 123, true),
  ('FSV14', '13791', 'MUHAMMED BILAL AT', 134, true),
  ('FSV15', '13929', 'MUHAMMED MUBEEN K', 32, true),
  ('FSV16', '13678', 'MOHAMMED SINAN P', 2, true),
  ('FSV17', '15092', 'MUHAMMED ZUWAIN', 33, true),
  ('FSV18', '14662', 'NAFIH OP', 21, true),
  ('FSV19', '13993', 'MOHAMMED DILSHAD KT', 35, true),
  ('FSV20', '15471', 'DILSHAD MK', 85, true),
  ('FSV21', '15308', 'MUHAMMED MARZOOQ', 54, true),
  ('FSV22', '13683', 'SAYED ABDULLAH ZAIDAN', 115, true),
  ('FSV23', '13694', 'SAYED AHMED FATHIH', 101, true)
ON CONFLICT (code) DO UPDATE SET
  cic_no = EXCLUDED.cic_no,
  supervisor_name = EXCLUDED.supervisor_name,
  college_affl_no = EXCLUDED.college_affl_no,
  is_active = EXCLUDED.is_active;
