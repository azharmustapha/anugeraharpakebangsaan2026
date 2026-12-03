-- White & Denim: private preregistration, atomic attendance and server-selected draws.
-- Apply with the matching app release. Historical tokens, numbers and winners survive.
BEGIN;
LOCK TABLE public.perhimpunan, public.kehadiran_peserta IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS penganjur text;
UPDATE public.perhimpunan SET penganjur = 'BRSA (sejarah)' WHERE penganjur IS NULL;
ALTER TABLE public.perhimpunan ALTER COLUMN penganjur SET DEFAULT 'Kelab JPA';
ALTER TABLE public.perhimpunan ALTER COLUMN penganjur SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.pendaftaran_peserta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  perhimpunan_id uuid NOT NULL REFERENCES public.perhimpunan(id) ON DELETE CASCADE,
  nama_pegawai text NOT NULL CHECK (char_length(btrim(nama_pegawai)) BETWEEN 1 AND 200),
  no_kp text NOT NULL CHECK (no_kp ~ '^[0-9]{12}$'),
  bahagian_unit text NOT NULL CHECK (char_length(btrim(bahagian_unit)) BETWEEN 1 AND 200),
  emel text,
  didaftar_oleh uuid REFERENCES auth.users(id),
  dicipta_pada timestamptz NOT NULL DEFAULT now(),
  UNIQUE (perhimpunan_id, no_kp),
  UNIQUE (id, perhimpunan_id)
);
ALTER TABLE public.pendaftaran_peserta ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pendaftaran_peserta FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pendaftaran_peserta TO authenticated;
DROP POLICY IF EXISTS preregistration_admin_read ON public.pendaftaran_peserta;
CREATE POLICY preregistration_admin_read ON public.pendaftaran_peserta FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS pendaftaran_id uuid;
ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS kaedah_pengesahan text NOT NULL DEFAULT 'legasi';
ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS disahkan_oleh uuid REFERENCES auth.users(id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.kehadiran_peserta'::regclass AND conname='attendance_preregistration_event_fk') THEN
    ALTER TABLE public.kehadiran_peserta ADD CONSTRAINT attendance_preregistration_event_fk
      FOREIGN KEY (pendaftaran_id,perhimpunan_id) REFERENCES public.pendaftaran_peserta(id,perhimpunan_id);
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_registration_unique ON public.kehadiran_peserta(pendaftaran_id);
ALTER TABLE public.kehadiran_peserta DROP CONSTRAINT IF EXISTS unik_kehadiran_pegawai;
DROP INDEX IF EXISTS public.attendance_normalized_name;

-- Remove every historical public creation/client-selected draw entry point.
DROP FUNCTION IF EXISTS public.register_attendance(text,text,text);
DROP FUNCTION IF EXISTS public.register_attendance(text,text,text,text,boolean);
DROP FUNCTION IF EXISTS public.save_cabutan_winner(uuid,uuid,uuid);

CREATE OR REPLACE FUNCTION public.normalize_identity_number(identity_number text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE normalized text;
BEGIN
  IF identity_number IS NULL OR identity_number !~ '^[0-9[:space:]-]+$' OR char_length(identity_number)>40 THEN
    RAISE EXCEPTION 'Nombor KP tidak sah.' USING ERRCODE='22023';
  END IF;
  normalized := regexp_replace(identity_number,'[[:space:]-]','','g');
  IF normalized !~ '^[0-9]{12}$' THEN
    RAISE EXCEPTION 'Nombor KP mestilah 12 digit.' USING ERRCODE='22023';
  END IF;
  RETURN normalized;
END $$;
REVOKE ALL ON FUNCTION public.normalize_identity_number(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.preregister_participants(event_id uuid, participants jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE item jsonb; imported integer; normalized_email text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF participants IS NULL OR jsonb_typeof(participants)<>'array' OR jsonb_array_length(participants) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Senarai prapendaftaran tidak sah (1 hingga 1000 peserta).' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.perhimpunan WHERE id=event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi tidak ditemui.' USING ERRCODE='P0002'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(participants) LOOP
    IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'nama_pegawai') IS DISTINCT FROM 'string'
      OR char_length(btrim(item->>'nama_pegawai')) NOT BETWEEN 1 AND 200
      OR jsonb_typeof(item->'bahagian_unit') IS DISTINCT FROM 'string' OR char_length(btrim(item->>'bahagian_unit')) NOT BETWEEN 1 AND 200
      OR jsonb_typeof(item->'no_kp') IS DISTINCT FROM 'string'
      OR (item ? 'emel' AND jsonb_typeof(item->'emel') NOT IN ('string','null')) THEN
      RAISE EXCEPTION 'Maklumat peserta tidak sah.' USING ERRCODE='22023';
    END IF;
    PERFORM public.normalize_identity_number(item->>'no_kp');
    normalized_email := nullif(lower(btrim(item->>'emel')),'');
    IF normalized_email IS NOT NULL AND (char_length(normalized_email)>254 OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$') THEN
      RAISE EXCEPTION 'Alamat e-mel tidak sah.' USING ERRCODE='22023';
    END IF;
  END LOOP;
  INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit,emel,didaftar_oleh)
    SELECT event_id,upper(btrim(value->>'nama_pegawai')),public.normalize_identity_number(value->>'no_kp'),
      btrim(value->>'bahagian_unit'),nullif(lower(btrim(value->>'emel')),''),auth.uid()
    FROM jsonb_array_elements(participants);
  GET DIAGNOSTICS imported = ROW_COUNT;
  RETURN imported;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP berulang dalam senarai atau telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;

CREATE OR REPLACE FUNCTION public.update_preregistered_participant(
  registration_id uuid, officer_name text, identity_number text, division text, email_address text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE registration public.pendaftaran_peserta; normalized_ic text; normalized_email text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  normalized_ic := public.normalize_identity_number(identity_number);
  normalized_email := nullif(lower(btrim(email_address)),'');
  IF officer_name IS NULL OR char_length(btrim(officer_name)) NOT BETWEEN 1 AND 200
    OR division IS NULL OR char_length(btrim(division)) NOT BETWEEN 1 AND 200
    OR (normalized_email IS NOT NULL AND (char_length(normalized_email)>254 OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$')) THEN
    RAISE EXCEPTION 'Maklumat peserta tidak sah.' USING ERRCODE='22023';
  END IF;
  SELECT r.* INTO registration FROM public.pendaftaran_peserta r WHERE r.id=registration_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Peserta tidak ditemui.' USING ERRCODE='P0002'; END IF;
  PERFORM 1 FROM public.perhimpunan WHERE id=registration.perhimpunan_id FOR UPDATE;
  SELECT r.* INTO registration FROM public.pendaftaran_peserta r WHERE r.id=registration_id FOR UPDATE;
  IF registration.no_kp<>normalized_ic AND EXISTS (SELECT 1 FROM public.kehadiran_peserta WHERE pendaftaran_id=registration_id) THEN
    RAISE EXCEPTION 'Nombor KP tidak boleh ditukar selepas kehadiran disahkan.' USING ERRCODE='22023';
  END IF;
  UPDATE public.pendaftaran_peserta SET nama_pegawai=upper(btrim(officer_name)),no_kp=normalized_ic,
    bahagian_unit=btrim(division),emel=normalized_email WHERE id=registration_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;

-- Internal helper is unreachable by API roles. All callers lock event first, then registration.
CREATE OR REPLACE FUNCTION public.record_participant_check_in(selected_event uuid, identity_number text, acting_admin uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE registration public.pendaftaran_peserta; new_token text; new_number bigint; active boolean;
BEGIN
  SELECT status_aktif INTO active FROM public.perhimpunan WHERE id=selected_event FOR UPDATE;
  IF active IS DISTINCT FROM true THEN RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE='P0001'; END IF;
  SELECT r.* INTO registration FROM public.pendaftaran_peserta r
    WHERE r.perhimpunan_id=selected_event AND r.no_kp=public.normalize_identity_number(identity_number) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rekod prapendaftaran tidak ditemui. Sila hubungi urus setia.' USING ERRCODE='P0002'; END IF;
  SELECT token_pasport INTO new_token FROM public.kehadiran_peserta WHERE pendaftaran_id=registration.id;
  IF FOUND THEN RETURN new_token; END IF;
  UPDATE public.perhimpunan SET next_passport_number=next_passport_number+1 WHERE id=selected_event
    RETURNING next_passport_number-1 INTO new_number;
  new_token := 'PAS-'||gen_random_uuid()::text;
  INSERT INTO public.kehadiran_peserta(perhimpunan_id,pendaftaran_id,nama_pegawai,bahagian_unit,emel,
    no_pasport,token_pasport,waktu_hadir,kaedah_pengesahan,disahkan_oleh)
  VALUES (selected_event,registration.id,registration.nama_pegawai,registration.bahagian_unit,registration.emel,
    new_number,new_token,clock_timestamp(),CASE WHEN acting_admin IS NULL THEN 'kendiri' ELSE 'admin' END,acting_admin);
  RETURN new_token;
END $$;
REVOKE ALL ON FUNCTION public.record_participant_check_in(uuid,text,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.check_in_participant(session_code text, identity_number text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE selected_event uuid;
BEGIN
  IF session_code IS NULL OR char_length(btrim(session_code)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Kod sesi tidak sah.' USING ERRCODE='22023';
  END IF;
  PERFORM public.normalize_identity_number(identity_number);
  SELECT id INTO selected_event FROM public.perhimpunan WHERE kod_sesi=upper(btrim(session_code));
  RETURN public.record_participant_check_in(selected_event,identity_number,null);
END $$;

CREATE OR REPLACE FUNCTION public.admin_check_in_participant(event_id uuid, identity_number text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  RETURN public.record_participant_check_in(event_id,identity_number,auth.uid());
END $$;

CREATE TABLE IF NOT EXISTS public.cabutan_permohonan (
  id uuid PRIMARY KEY REFERENCES public.cabutan_pemenang(id),
  perhimpunan_id uuid NOT NULL REFERENCES public.perhimpunan(id) ON DELETE CASCADE,
  keputusan jsonb NOT NULL
);
ALTER TABLE public.cabutan_permohonan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cabutan_permohonan FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.draw_cabutan_winner(draw_id uuid, event_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE active boolean; saved public.cabutan_permohonan; candidates jsonb; selected uuid;
  participant public.kehadiran_peserta; winner public.cabutan_pemenang; result jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF draw_id IS NULL OR event_id IS NULL THEN RAISE EXCEPTION 'Maklumat cabutan tidak sah.' USING ERRCODE='22023'; END IF;
  SELECT p.status_aktif INTO active FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  SELECT r.* INTO saved FROM public.cabutan_permohonan r WHERE r.id=draw_id;
  IF FOUND THEN
    IF saved.perhimpunan_id<>event_id THEN RAISE EXCEPTION 'Maklumat cabutan tidak sepadan.' USING ERRCODE='22023'; END IF;
    RETURN saved.keputusan;
  END IF;
  IF active IS DISTINCT FROM true THEN RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE='P0001'; END IF;
  SELECT jsonb_agg(jsonb_build_object('id',k.id,'no_pasport',k.no_pasport) ORDER BY k.no_pasport) INTO candidates
    FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id AND k.no_pasport>5
      AND NOT EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.peserta_id=k.id);
  IF candidates IS NULL THEN RAISE EXCEPTION 'Tiada peserta layak untuk cabutan.' USING ERRCODE='P0002'; END IF;
  -- Pick from this exact persisted snapshot, not a second independently queried set.
  SELECT (value->>'id')::uuid INTO selected FROM jsonb_array_elements(candidates) ORDER BY random() LIMIT 1;
  SELECT k.* INTO participant FROM public.kehadiran_peserta k WHERE k.id=selected;
  INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport)
    VALUES (draw_id,event_id,participant.id,participant.nama_pegawai,participant.bahagian_unit,participant.no_pasport)
    RETURNING * INTO winner;
  result := jsonb_build_object('winner',to_jsonb(winner),'candidates',candidates);
  INSERT INTO public.cabutan_permohonan(id,perhimpunan_id,keputusan) VALUES (draw_id,event_id,result);
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.update_event_details(event_id uuid,event_title text,event_theme text,event_date date,start_time text,venue text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF event_title IS NULL OR char_length(btrim(event_title)) NOT BETWEEN 1 AND 200
    OR event_date IS NULL OR venue IS NULL OR char_length(btrim(venue)) NOT BETWEEN 1 AND 200
    OR char_length(coalesce(event_theme,''))>500
    OR start_time IS NULL OR start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' THEN
    RAISE EXCEPTION 'Maklumat sesi tidak sah.' USING ERRCODE='22023';
  END IF;
  UPDATE public.perhimpunan SET tajuk=btrim(event_title),tema=coalesce(nullif(btrim(event_theme),''),'White & Denim'),
    tarikh=event_date,masa_mula=start_time::time,lokasi=btrim(venue),penganjur='Kelab JPA' WHERE id=event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi tidak ditemui.' USING ERRCODE='P0002'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.create_event(event_title text,event_theme text,event_date date,start_time text,venue text,session_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE created_event public.perhimpunan;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF event_title IS NULL OR char_length(btrim(event_title)) NOT BETWEEN 1 AND 200
    OR event_date IS NULL OR venue IS NULL OR char_length(btrim(venue)) NOT BETWEEN 1 AND 200
    OR session_code IS NULL OR char_length(btrim(session_code)) NOT BETWEEN 1 AND 80
    OR char_length(coalesce(event_theme,''))>500
    OR start_time IS NULL OR start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' THEN
    RAISE EXCEPTION 'Maklumat sesi tidak sah.' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(20261007,1);
  UPDATE public.perhimpunan SET status_aktif=false WHERE status_aktif;
  INSERT INTO public.perhimpunan(tajuk,tema,tarikh,masa_mula,lokasi,kod_sesi,status_aktif,penganjur)
    VALUES (btrim(event_title),coalesce(nullif(btrim(event_theme),''),'White & Denim'),event_date,start_time::time,
      btrim(venue),upper(btrim(session_code)),true,'Kelab JPA') RETURNING * INTO created_event;
  RETURN to_jsonb(created_event);
END $$;

REVOKE ALL ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text),public.check_in_participant(text,text),
  public.admin_check_in_participant(uuid,text),public.draw_cabutan_winner(uuid,uuid),
  public.update_event_details(uuid,text,text,date,text,text),public.create_event(text,text,date,text,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_participant(text,text) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text),public.admin_check_in_participant(uuid,text),
  public.draw_cabutan_winner(uuid,uuid),public.update_event_details(uuid,text,text,date,text,text),
  public.create_event(text,text,date,text,text,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
