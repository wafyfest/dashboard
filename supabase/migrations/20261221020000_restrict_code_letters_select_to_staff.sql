-- Restrict code_letters SELECT strictly to staff roles (never expose blind codes to colleges/students)
DROP POLICY IF EXISTS code_letters_select_staff ON public.code_letters;
CREATE POLICY code_letters_select_staff ON public.code_letters
  FOR SELECT TO authenticated
  USING (
    (SELECT auth_user_role() AS auth_user_role) = ANY (
      ARRAY['admin'::user_role, 'stage_controller'::user_role, 'convenor'::user_role, 'result_entry'::user_role]
    )
  );
