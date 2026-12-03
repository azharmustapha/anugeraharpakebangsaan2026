-- Append-only audit history. Existing records are not presented as past activity.
BEGIN;

CREATE SCHEMA IF NOT EXISTS audit_private;
REVOKE ALL ON SCHEMA audit_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.audit_trail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid,
  actor_email text,
  actor_role text NOT NULL DEFAULT 'system',
  table_name text NOT NULL,
  operation text NOT NULL CHECK (operation IN ('INSERT','UPDATE','DELETE')),
  record_id uuid NOT NULL,
  record_label text,
  event_id uuid,
  before_data jsonb,
  after_data jsonb
);
-- Intentionally no foreign keys: removing users/events must never remove history.
CREATE INDEX IF NOT EXISTS audit_trail_recent ON public.audit_trail (occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS audit_trail_event_recent ON public.audit_trail (event_id, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS audit_trail_table_recent ON public.audit_trail (table_name, occurred_at DESC, id DESC);
ALTER TABLE public.audit_trail ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_trail FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.audit_trail TO authenticated;
DROP POLICY IF EXISTS audit_admin_read ON public.audit_trail;
CREATE POLICY audit_admin_read ON public.audit_trail FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION audit_private.reject_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Rekod audit tidak boleh diubah atau dipadam.' USING ERRCODE='42501';
END $$;
REVOKE ALL ON FUNCTION audit_private.reject_mutation() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS audit_trail_immutable ON public.audit_trail;
CREATE TRIGGER audit_trail_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON public.audit_trail
  FOR EACH STATEMENT EXECUTE FUNCTION audit_private.reject_mutation();

-- This private, non-RPC trigger needs its owner's INSERT privilege because callers
-- (including admins and anonymous check-in RPCs) cannot write to the audit table.
CREATE OR REPLACE FUNCTION audit_private.capture_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous jsonb;
  next_value jsonb;
  item jsonb;
  subject uuid := auth.uid();
  email_snapshot text;
BEGIN
  IF TG_OP='UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN RETURN NEW; END IF;
  IF TG_OP <> 'INSERT' THEN previous := to_jsonb(OLD) - 'token_pasport' - 'no_kp'; END IF;
  IF TG_OP <> 'DELETE' THEN next_value := to_jsonb(NEW) - 'token_pasport' - 'no_kp'; END IF;
  item := coalesce(next_value, previous);
  IF subject IS NOT NULL THEN
    SELECT to_jsonb(u)->>'email' INTO email_snapshot FROM auth.users u WHERE u.id=subject;
  END IF;
  INSERT INTO public.audit_trail(actor_id,actor_email,actor_role,table_name,operation,record_id,record_label,event_id,before_data,after_data)
  VALUES (subject,email_snapshot,coalesce(nullif(current_setting('role',true),'none'),'system'),
    TG_TABLE_NAME,TG_OP,coalesce(item->>'id',item->>'user_id')::uuid,
    coalesce(item->>'nama_pegawai',item->>'tajuk_agenda',item->>'tajuk',item->>'user_id'),
    CASE WHEN TG_TABLE_NAME='perhimpunan' THEN (item->>'id')::uuid ELSE (item->>'perhimpunan_id')::uuid END,
    previous,next_value);
  RETURN coalesce(NEW,OLD);
END $$;
REVOKE ALL ON FUNCTION audit_private.capture_change() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE name text;
BEGIN
  -- Supabase default privileges may otherwise give the service key direct writes.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    REVOKE ALL ON public.audit_trail FROM service_role;
    REVOKE ALL ON SCHEMA audit_private FROM service_role;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA audit_private FROM service_role;
  END IF;
  FOREACH name IN ARRAY ARRAY['perhimpunan','pendaftaran_peserta','kehadiran_peserta','atur_cara','cabutan_pemenang','admin_users'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS capture_audit_change ON public.%I',name);
    EXECUTE format('CREATE TRIGGER capture_audit_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION audit_private.capture_change()',name);
    -- TRUNCATE does not fire row triggers. Reject it to prevent unrecorded bulk loss.
    EXECUTE format('DROP TRIGGER IF EXISTS prevent_unaudited_truncate ON public.%I',name);
    EXECUTE format('CREATE TRIGGER prevent_unaudited_truncate BEFORE TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION audit_private.reject_mutation()',name);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;
