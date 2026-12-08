-- Manual table seating from the preregistration Excel. Existing table numbers survive as text.
BEGIN;
-- Secretariat-assigned table label, e.g. '12', 'VIP 1' or 'A3'. NULL means no table.
ALTER TABLE public.pendaftaran_peserta ADD COLUMN IF NOT EXISTS no_meja text;
UPDATE public.pendaftaran_peserta SET no_meja=nullif(btrim(no_meja),'')
  WHERE no_meja IS DISTINCT FROM nullif(btrim(no_meja),'');
ALTER TABLE public.pendaftaran_peserta DROP CONSTRAINT IF EXISTS preregistration_table_label;
ALTER TABLE public.pendaftaran_peserta ADD CONSTRAINT preregistration_table_label
  CHECK (no_meja IS NULL OR (no_meja=btrim(no_meja) AND char_length(no_meja) BETWEEN 1 AND 20));

-- Stop random allocation before changing the column it writes.
DROP TRIGGER IF EXISTS attendance_assign_table ON public.kehadiran_peserta;
DROP FUNCTION IF EXISTS public.assign_attendance_table();
DROP FUNCTION IF EXISTS public.update_event_with_seating(uuid,text,text,date,text,text,integer,integer);
DROP FUNCTION IF EXISTS public.create_event_with_seating(text,text,date,text,text,text,integer,integer);
DROP FUNCTION IF EXISTS public.set_event_seating(uuid,integer,integer);
DROP FUNCTION IF EXISTS public.available_event_table(uuid,integer,integer);
-- perhimpunan.jumlah_meja and peserta_semeja are kept for history but no longer used.

-- Attendance keeps the table label shown on the ticket. Integer labels convert losslessly.
ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS no_meja text;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT c.conname FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
    WHERE c.conrelid='public.kehadiran_peserta'::regclass AND c.contype='c' AND a.attname='no_meja'
  LOOP
    EXECUTE format('ALTER TABLE public.kehadiran_peserta DROP CONSTRAINT %I',item.conname);
  END LOOP;
  IF (SELECT data_type FROM information_schema.columns WHERE table_schema='public'
      AND table_name='kehadiran_peserta' AND column_name='no_meja')<>'text' THEN
    ALTER TABLE public.kehadiran_peserta ALTER COLUMN no_meja TYPE text USING no_meja::text;
  END IF;
END $$;
UPDATE public.kehadiran_peserta SET no_meja=nullif(btrim(no_meja),'')
  WHERE no_meja IS DISTINCT FROM nullif(btrim(no_meja),'');
ALTER TABLE public.kehadiran_peserta ADD CONSTRAINT attendance_table_label
  CHECK (no_meja IS NULL OR (no_meja=btrim(no_meja) AND char_length(no_meja) BETWEEN 1 AND 20));
CREATE INDEX IF NOT EXISTS attendance_event_table ON public.kehadiran_peserta(perhimpunan_id,no_meja);

CREATE OR REPLACE FUNCTION public.preregister_participants(event_id uuid, participants jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE item jsonb; imported integer; normalized_email text; job text; phone text; division text; seat text;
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
    seat := nullif(btrim(item->>'no_meja'),'');
    IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'nama_pegawai') IS DISTINCT FROM 'string'
      OR char_length(btrim(item->>'nama_pegawai')) NOT BETWEEN 1 AND 200
      OR jsonb_typeof(item->'no_kp') IS DISTINCT FROM 'string'
      OR (item ? 'bahagian_unit' AND jsonb_typeof(item->'bahagian_unit') NOT IN ('string','null'))
      OR char_length(division)>200
      OR (item ? 'emel' AND jsonb_typeof(item->'emel') NOT IN ('string','null'))
      OR (item ? 'jawatan' AND jsonb_typeof(item->'jawatan') NOT IN ('string','null'))
      OR (item ? 'no_telefon_bimbit' AND jsonb_typeof(item->'no_telefon_bimbit') NOT IN ('string','null'))
      OR (item ? 'no_meja' AND jsonb_typeof(item->'no_meja') NOT IN ('string','null'))
      OR char_length(seat)>20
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
  INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit,emel,jawatan,no_telefon_bimbit,no_meja,didaftar_oleh)
    SELECT event_id,upper(btrim(value->>'nama_pegawai')),public.normalize_identity_number(value->>'no_kp'),
      nullif(btrim(value->>'bahagian_unit'),''),nullif(lower(btrim(value->>'emel')),''),
      nullif(btrim(value->>'jawatan'),''),nullif(btrim(value->>'no_telefon_bimbit'),''),
      nullif(btrim(value->>'no_meja'),''),auth.uid()
    FROM jsonb_array_elements(participants);
  GET DIAGNOSTICS imported = ROW_COUNT;
  RETURN imported;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP berulang dalam senarai atau telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;

-- Replace the old signature rather than exposing ambiguous RPC overloads.
-- table_number: NULL keeps the current table (older clients), '' clears it.
DROP FUNCTION IF EXISTS public.update_preregistered_participant(uuid,text,text,text,text,text,text);
CREATE OR REPLACE FUNCTION public.update_preregistered_participant(
  registration_id uuid, officer_name text, identity_number text, division text, email_address text,
  job_title text DEFAULT NULL, mobile_number text DEFAULT NULL, table_number text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE registration public.pendaftaran_peserta; normalized_ic text; normalized_email text; job text; phone text; seat text;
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
  seat := CASE WHEN table_number IS NULL THEN registration.no_meja ELSE nullif(btrim(table_number),'') END;
  IF officer_name IS NULL OR char_length(btrim(officer_name)) NOT BETWEEN 1 AND 200
    OR char_length(btrim(division))>200
    OR (job IS NOT NULL AND char_length(job)>200)
    OR char_length(seat)>20
    OR (phone IS NOT NULL AND (char_length(phone)>30
      OR phone !~ '^\+?[0-9][0-9[:space:]()-]*$' OR char_length(regexp_replace(phone,'[^0-9]','','g'))<7))
    OR (normalized_email IS NOT NULL AND (char_length(normalized_email)>254 OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$')) THEN
    RAISE EXCEPTION 'Maklumat peserta tidak sah.' USING ERRCODE='22023';
  END IF;
  IF registration.no_kp<>normalized_ic AND EXISTS (SELECT 1 FROM public.kehadiran_peserta WHERE pendaftaran_id=registration_id) THEN
    RAISE EXCEPTION 'Nombor KP tidak boleh ditukar selepas kehadiran disahkan.' USING ERRCODE='22023';
  END IF;
  UPDATE public.pendaftaran_peserta SET nama_pegawai=upper(btrim(officer_name)),no_kp=normalized_ic,
    bahagian_unit=nullif(btrim(division),''),emel=normalized_email,jawatan=job,no_telefon_bimbit=phone,no_meja=seat
    WHERE id=registration_id;
  -- Seating can change on the day: the ticket and QR check read the attendance row.
  UPDATE public.kehadiran_peserta SET no_meja=seat
    WHERE pendaftaran_id=registration_id AND no_meja IS DISTINCT FROM seat;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;
REVOKE ALL ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text,text,text,text) TO authenticated;

-- Check-in copies the secretariat's table; there is no capacity rejection.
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
    no_pasport,no_meja,token_pasport,waktu_hadir,kaedah_pengesahan,disahkan_oleh)
  VALUES (selected_event,registration.id,registration.nama_pegawai,coalesce(registration.bahagian_unit,''),registration.emel,
    new_number,registration.no_meja,new_token,clock_timestamp(),CASE WHEN acting_admin IS NULL THEN 'kendiri' ELSE 'admin' END,acting_admin);
  RETURN new_token;
END $$;
REVOKE ALL ON FUNCTION public.record_participant_check_in(uuid,text,uuid) FROM PUBLIC,anon,authenticated;

-- Same public ticket contract; no_meja is now a text label (or null).
CREATE OR REPLACE FUNCTION public.get_passport(passport_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'nama_pegawai',k.nama_pegawai,'bahagian_unit',k.bahagian_unit,
    'waktu_hadir',k.waktu_hadir,'token_pasport',k.token_pasport,'no_pasport',k.no_pasport,'no_meja',k.no_meja,
    'perhimpunan',jsonb_build_object('tajuk',p.tajuk,'tema',p.tema,
      'tarikh',p.tarikh,'lokasi',p.lokasi,'kod_sesi',p.kod_sesi)
  ) FROM public.kehadiran_peserta k JOIN public.perhimpunan p ON p.id=k.perhimpunan_id
  WHERE k.token_pasport=passport_token
    AND passport_token ~* '^PAS-([A-F0-9]{8}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_passport(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_passport(text) TO anon,authenticated;

-- Event renamed to Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026.
-- New defaults only: existing event rows keep their saved title, theme and organiser.
ALTER TABLE public.perhimpunan ALTER COLUMN penganjur SET DEFAULT 'Urus Setia Majlis Pengiktirafan ARPA';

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
  UPDATE public.perhimpunan SET tajuk=btrim(event_title),
    tema=coalesce(nullif(btrim(event_theme),''),'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026'),
    tarikh=event_date,masa_mula=start_time::time,lokasi=btrim(venue),penganjur='Urus Setia Majlis Pengiktirafan ARPA' WHERE id=event_id;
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
    VALUES (btrim(event_title),coalesce(nullif(btrim(event_theme),''),'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026'),
      event_date,start_time::time,btrim(venue),upper(btrim(session_code)),true,'Urus Setia Majlis Pengiktirafan ARPA') RETURNING * INTO created_event;
  RETURN to_jsonb(created_event);
END $$;
REVOKE ALL ON FUNCTION public.update_event_details(uuid,text,text,date,text,text),
  public.create_event(text,text,date,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.update_event_details(uuid,text,text,date,text,text),
  public.create_event(text,text,date,text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
