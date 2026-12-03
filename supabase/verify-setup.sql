-- Read-only checks for a newly installed ARPA database.
SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname IN ('perhimpunan','atur_cara','admin_users','pendaftaran_peserta',
    'kehadiran_peserta','cabutan_pemenang','cabutan_permohonan','audit_trail')
ORDER BY c.relname;

SELECT p.proname AS function_name, pg_get_function_identity_arguments(p.oid) AS arguments,
  has_function_privilege('anon',p.oid,'EXECUTE') AS public_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') AS signed_in_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN
  ('create_event','update_event_details','check_in_participant','get_passport',
   'get_attendance_count','preregister_participants','draw_cabutan_winner')
ORDER BY p.proname;

SELECT count(*) AS event_count,
  count(*) FILTER (WHERE status_aktif) AS active_event_count
FROM public.perhimpunan;

SELECT count(*) AS approved_admin_count FROM public.admin_users;
