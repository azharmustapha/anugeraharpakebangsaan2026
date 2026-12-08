-- Read-only role checks. No application records are inserted, updated or deleted.
BEGIN;

DO $$
DECLARE actor uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND
      (NOT c.relrowsecurity OR NOT EXISTS(SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid))) THEN
    RAISE EXCEPTION 'Every application table must have RLS enabled and an explicit policy';
  END IF;
  actor:=gen_random_uuid();
  WHILE EXISTS(SELECT 1 FROM public.admin_users WHERE user_id=actor) LOOP actor:=gen_random_uuid(); END LOOP;
  PERFORM set_config('rls_test.member_id',actor::text,true);
  PERFORM set_config('rls_test.admin_id',coalesce((SELECT user_id::text FROM public.admin_users LIMIT 1),''),true);
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
END $$;

SET LOCAL ROLE anon;
DO $$
DECLARE table_name text;
BEGIN
  PERFORM 1 FROM public.perhimpunan LIMIT 1;
  PERFORM 1 FROM public.atur_cara LIMIT 1;
  FOREACH table_name IN ARRAY ARRAY['admin_users','pendaftaran_peserta','kehadiran_peserta',
    'cabutan_pemenang','cabutan_permohonan','audit_trail'] LOOP
    BEGIN
      EXECUTE format('SELECT 1 FROM public.%I LIMIT 1',table_name);
      RAISE EXCEPTION 'Anonymous table access unexpectedly permitted: %',table_name;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
END $$;
RESET ROLE;

DO $$ BEGIN
  PERFORM set_config('request.jwt.claim.sub',current_setting('rls_test.member_id'),true);
  PERFORM set_config('request.jwt.claims',json_build_object('sub',current_setting('rls_test.member_id'),'role','authenticated')::text,true);
END $$;
SET LOCAL ROLE authenticated;
DO $$
DECLARE table_name text; visible boolean;
BEGIN
  IF public.is_admin() THEN RAISE EXCEPTION 'Non-member was treated as an administrator'; END IF;
  FOREACH table_name IN ARRAY ARRAY['admin_users','pendaftaran_peserta','kehadiran_peserta','cabutan_pemenang','audit_trail'] LOOP
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I)',table_name) INTO visible;
    IF visible THEN RAISE EXCEPTION 'Non-member can read private rows: %',table_name; END IF;
  END LOOP;
  IF has_table_privilege(current_user,'public.admin_users','INSERT')
    OR has_table_privilege(current_user,'public.audit_trail','DELETE') THEN
    RAISE EXCEPTION 'Direct membership or audit mutation privileges are too broad';
  END IF;
END $$;
RESET ROLE;

DO $$ BEGIN
  PERFORM set_config('request.jwt.claim.sub',current_setting('rls_test.admin_id'),true);
  PERFORM set_config('request.jwt.claims',json_build_object('sub',current_setting('rls_test.admin_id'),'role','authenticated')::text,true);
END $$;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
  IF current_setting('rls_test.admin_id')<>'' THEN
    IF NOT public.is_admin() THEN RAISE EXCEPTION 'Approved admin access was broken'; END IF;
    PERFORM 1 FROM public.kehadiran_peserta LIMIT 1;
    PERFORM 1 FROM public.pendaftaran_peserta LIMIT 1;
    PERFORM 1 FROM public.cabutan_pemenang LIMIT 1;
    PERFORM 1 FROM public.audit_trail LIMIT 1;
  END IF;
  IF has_table_privilege(current_user,'public.cabutan_permohonan','SELECT')
    OR has_table_privilege(current_user,'public.perhimpunan','UPDATE') THEN
    RAISE EXCEPTION 'Internal snapshots or event mutations bypass validated RPCs';
  END IF;
END $$;

ROLLBACK;
