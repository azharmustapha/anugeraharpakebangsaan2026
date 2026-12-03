-- Only name and IC are required for preregistration. Preserve existing access controls.
BEGIN;
ALTER TABLE public.pendaftaran_peserta ALTER COLUMN bahagian_unit DROP NOT NULL;
ALTER TABLE public.pendaftaran_peserta ALTER COLUMN bahagian_unit DROP DEFAULT;
ALTER TABLE public.pendaftaran_peserta DROP CONSTRAINT IF EXISTS preregistration_contact_details;
ALTER TABLE public.pendaftaran_peserta DROP CONSTRAINT IF EXISTS preregistration_optional_details;
UPDATE public.pendaftaran_peserta SET
  bahagian_unit=nullif(btrim(bahagian_unit),''), jawatan=nullif(btrim(jawatan),''),
  no_telefon_bimbit=nullif(btrim(no_telefon_bimbit),'')
WHERE bahagian_unit IS DISTINCT FROM nullif(btrim(bahagian_unit),'')
  OR jawatan IS DISTINCT FROM nullif(btrim(jawatan),'')
  OR no_telefon_bimbit IS DISTINCT FROM nullif(btrim(no_telefon_bimbit),'');
ALTER TABLE public.pendaftaran_peserta ADD CONSTRAINT preregistration_optional_details CHECK (
  (bahagian_unit IS NULL OR char_length(btrim(bahagian_unit)) BETWEEN 1 AND 200)
  AND (jawatan IS NULL OR char_length(btrim(jawatan)) BETWEEN 1 AND 200)
  AND (no_telefon_bimbit IS NULL OR (char_length(no_telefon_bimbit)<=30
    AND no_telefon_bimbit ~ '^\+?[0-9][0-9[:space:]()-]*$'
    AND char_length(regexp_replace(no_telefon_bimbit,'[^0-9]','','g'))>=7))
);

CREATE OR REPLACE FUNCTION public.preregister_participants(event_id uuid, participants jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE item jsonb; imported integer; normalized_email text; job text; phone text; division text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF participants IS NULL OR jsonb_typeof(participants)<>'array' OR jsonb_array_length(participants) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Senarai prapendaftaran tidak sah (1 hingga 1000 peserta).' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.perhimpunan WHERE id=event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi tidak ditemui.' USING ERRCODE='P0002'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(participants) LOOP
    job := nullif(btrim(item->>'jawatan'),'');
    phone := nullif(btrim(item->>'no_telefon_bimbit'),'');
    division := nullif(btrim(item->>'bahagian_unit'),'');
    IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'nama_pegawai') IS DISTINCT FROM 'string'
      OR char_length(btrim(item->>'nama_pegawai')) NOT BETWEEN 1 AND 200
      OR jsonb_typeof(item->'no_kp') IS DISTINCT FROM 'string'
      OR (item ? 'bahagian_unit' AND jsonb_typeof(item->'bahagian_unit') NOT IN ('string','null'))
      OR char_length(division)>200
      OR (item ? 'emel' AND jsonb_typeof(item->'emel') NOT IN ('string','null'))
      OR (item ? 'jawatan' AND jsonb_typeof(item->'jawatan') NOT IN ('string','null'))
      OR (item ? 'no_telefon_bimbit' AND jsonb_typeof(item->'no_telefon_bimbit') NOT IN ('string','null'))
      OR (job IS NOT NULL AND char_length(job)>200)
      OR (phone IS NOT NULL AND (char_length(phone)>30
        OR phone !~ '^\+?[0-9][0-9[:space:]()-]*$' OR char_length(regexp_replace(phone,'[^0-9]','','g'))<7)) THEN
      RAISE EXCEPTION 'Maklumat peserta tidak sah.' USING ERRCODE='22023';
    END IF;
    PERFORM public.normalize_identity_number(item->>'no_kp');
    normalized_email := nullif(lower(btrim(item->>'emel')),'');
    IF normalized_email IS NOT NULL AND (char_length(normalized_email)>254 OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$') THEN
      RAISE EXCEPTION 'Alamat e-mel tidak sah.' USING ERRCODE='22023';
    END IF;
  END LOOP;
  INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit,emel,jawatan,no_telefon_bimbit,didaftar_oleh)
    SELECT event_id,upper(btrim(value->>'nama_pegawai')),public.normalize_identity_number(value->>'no_kp'),
      nullif(btrim(value->>'bahagian_unit'),''),nullif(lower(btrim(value->>'emel')),''),
      nullif(btrim(value->>'jawatan'),''),nullif(btrim(value->>'no_telefon_bimbit'),''),auth.uid()
    FROM jsonb_array_elements(participants);
  GET DIAGNOSTICS imported = ROW_COUNT;
  RETURN imported;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP berulang dalam senarai atau telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;

CREATE OR REPLACE FUNCTION public.update_preregistered_participant(
  registration_id uuid, officer_name text, identity_number text, division text, email_address text,
  job_title text DEFAULT NULL, mobile_number text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE registration public.pendaftaran_peserta; normalized_ic text; normalized_email text; job text; phone text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  normalized_ic := public.normalize_identity_number(identity_number);
  normalized_email := nullif(lower(btrim(email_address)),'');
  SELECT r.* INTO registration FROM public.pendaftaran_peserta r WHERE r.id=registration_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Peserta tidak ditemui.' USING ERRCODE='P0002'; END IF;
  PERFORM 1 FROM public.perhimpunan WHERE id=registration.perhimpunan_id FOR UPDATE;
  SELECT r.* INTO registration FROM public.pendaftaran_peserta r WHERE r.id=registration_id FOR UPDATE;
  job := nullif(btrim(job_title),'');
  phone := nullif(btrim(mobile_number),'');
  IF officer_name IS NULL OR char_length(btrim(officer_name)) NOT BETWEEN 1 AND 200
    OR char_length(btrim(division))>200
    OR (job IS NOT NULL AND char_length(job)>200)
    OR (phone IS NOT NULL AND (char_length(phone)>30
      OR phone !~ '^\+?[0-9][0-9[:space:]()-]*$' OR char_length(regexp_replace(phone,'[^0-9]','','g'))<7))
    OR (normalized_email IS NOT NULL AND (char_length(normalized_email)>254 OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$')) THEN
    RAISE EXCEPTION 'Maklumat peserta tidak sah.' USING ERRCODE='22023';
  END IF;
  IF registration.no_kp<>normalized_ic AND EXISTS (SELECT 1 FROM public.kehadiran_peserta WHERE pendaftaran_id=registration_id) THEN
    RAISE EXCEPTION 'Nombor KP tidak boleh ditukar selepas kehadiran disahkan.' USING ERRCODE='22023';
  END IF;
  UPDATE public.pendaftaran_peserta SET nama_pegawai=upper(btrim(officer_name)),no_kp=normalized_ic,
    bahagian_unit=nullif(btrim(division),''),emel=normalized_email,jawatan=job,no_telefon_bimbit=phone WHERE id=registration_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;
REVOKE ALL ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text,text,text) TO authenticated;
-- Attendance/card labels remain text; the source registration retains SQL NULL.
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
  VALUES (selected_event,registration.id,registration.nama_pegawai,coalesce(registration.bahagian_unit,''),registration.emel,
    new_number,new_token,clock_timestamp(),CASE WHEN acting_admin IS NULL THEN 'kendiri' ELSE 'admin' END,acting_admin);
  RETURN new_token;
END $$;
REVOKE ALL ON FUNCTION public.record_participant_check_in(uuid,text,uuid) FROM PUBLIC,anon,authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
