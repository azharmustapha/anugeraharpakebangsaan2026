-- Canonical application-table policies. No rows or RPC signatures are changed.
BEGIN;

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perhimpunan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atur_cara ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kehadiran_peserta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pendaftaran_peserta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabutan_pemenang ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cabutan_permohonan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_trail ENABLE ROW LEVEL SECURITY;

-- Permissive policies combine with OR: remove stale/over-broad policies before
-- installing the complete allowlist. Identifiers come from this fixed table set
-- and PostgreSQL's catalog, and are quoted with %I rather than concatenated.
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT tablename,policyname FROM pg_policies
    WHERE schemaname='public' AND tablename IN (
      'admin_users','perhimpunan','atur_cara','kehadiran_peserta',
      'pendaftaran_peserta','cabutan_pemenang','cabutan_permohonan','audit_trail',
      'atur_cara_import_backups')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I',item.policyname,item.tablename);
  END LOOP;
END $$;

REVOKE ALL ON public.admin_users,public.perhimpunan,public.atur_cara,
  public.kehadiran_peserta,public.pendaftaran_peserta,public.cabutan_pemenang,
  public.cabutan_permohonan,public.audit_trail FROM PUBLIC,anon,authenticated;

GRANT SELECT ON public.perhimpunan,public.atur_cara TO anon,authenticated;
GRANT SELECT ON public.admin_users,public.kehadiran_peserta,
  public.pendaftaran_peserta,public.cabutan_pemenang,public.audit_trail TO authenticated;
GRANT INSERT,UPDATE,DELETE ON public.atur_cara TO authenticated;

CREATE POLICY events_public_read ON public.perhimpunan
  FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY agendas_public_read ON public.atur_cara
  FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY admin_membership_self ON public.admin_users
  FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
CREATE POLICY attendance_admin_read ON public.kehadiran_peserta
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY preregistration_admin_read ON public.pendaftaran_peserta
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY cabutan_admin_read ON public.cabutan_pemenang
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY audit_admin_read ON public.audit_trail
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY agenda_admin_insert ON public.atur_cara
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY agenda_admin_update ON public.atur_cara
  FOR UPDATE TO authenticated USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY agenda_admin_delete ON public.atur_cara
  FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

-- Internal draw snapshots can only be accessed through validated owner-run RPCs.
-- Restrictive denial survives an accidental future permissive policy or grant.
CREATE POLICY draw_requests_api_deny ON public.cabutan_permohonan
  AS RESTRICTIVE FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);

-- A legacy seed optionally creates this owner-only recovery table. Do not create
-- it in installations that have never imported that historical agenda.
DO $$
BEGIN
  IF to_regclass('public.atur_cara_import_backups') IS NOT NULL THEN
    ALTER TABLE public.atur_cara_import_backups ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON public.atur_cara_import_backups FROM PUBLIC,anon,authenticated;
    CREATE POLICY agenda_backups_api_deny ON public.atur_cara_import_backups
      AS RESTRICTIVE FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
  END IF;
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;
