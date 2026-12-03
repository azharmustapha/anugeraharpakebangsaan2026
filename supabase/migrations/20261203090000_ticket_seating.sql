-- Persistent random table allocation, serialized with check-in on the event row.
BEGIN;
ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS jumlah_meja integer
  CHECK (jumlah_meja BETWEEN 1 AND 10000);
ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS peserta_semeja integer
  CHECK (peserta_semeja BETWEEN 1 AND 1000);
ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS no_meja integer CHECK (no_meja > 0);
CREATE INDEX IF NOT EXISTS attendance_event_table ON public.kehadiran_peserta(perhimpunan_id,no_meja);

CREATE OR REPLACE FUNCTION public.available_event_table(event_id uuid, table_count integer, seats_per_table integer)
RETURNS integer LANGUAGE sql VOLATILE SET search_path = '' AS $$
  SELECT t.number FROM generate_series(1,table_count) AS t(number)
  LEFT JOIN (SELECT k.no_meja,count(*) AS occupied FROM public.kehadiran_peserta k
    WHERE k.perhimpunan_id=event_id GROUP BY k.no_meja) AS used ON used.no_meja=t.number
  WHERE coalesce(used.occupied,0)<seats_per_table ORDER BY random() LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.available_event_table(uuid,integer,integer) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.assign_attendance_table()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE event public.perhimpunan;
BEGIN
  SELECT p.* INTO event FROM public.perhimpunan p WHERE p.id=NEW.perhimpunan_id FOR UPDATE;
  -- Legacy events keep working until the secretariat configures their seating.
  IF event.jumlah_meja IS NULL OR event.peserta_semeja IS NULL THEN NEW.no_meja:=NULL; RETURN NEW; END IF;
  NEW.no_meja:=public.available_event_table(event.id,event.jumlah_meja,event.peserta_semeja);
  IF NEW.no_meja IS NULL THEN
    RAISE EXCEPTION 'Semua meja telah penuh. Sila hubungi urus setia di kaunter.' USING ERRCODE='P0003';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.assign_attendance_table() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS attendance_assign_table ON public.kehadiran_peserta;
CREATE TRIGGER attendance_assign_table BEFORE INSERT ON public.kehadiran_peserta
  FOR EACH ROW EXECUTE FUNCTION public.assign_attendance_table();

CREATE OR REPLACE FUNCTION public.set_event_seating(event_id uuid,table_count integer,seats_per_table integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE event public.perhimpunan; attendee uuid; assigned integer;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF table_count IS NULL OR table_count NOT BETWEEN 1 AND 10000
    OR seats_per_table IS NULL OR seats_per_table NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Jumlah meja mesti antara 1–10000 dan peserta semeja antara 1–1000.' USING ERRCODE='22023';
  END IF;
  SELECT p.* INTO event FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi tidak ditemui.' USING ERRCODE='P0002'; END IF;
  IF EXISTS (SELECT 1 FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id
    GROUP BY k.no_meja HAVING k.no_meja>table_count OR (k.no_meja IS NOT NULL AND count(*)>seats_per_table))
    OR (SELECT count(*) FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id)>table_count::bigint*seats_per_table THEN
    RAISE EXCEPTION 'Kapasiti baharu tidak mencukupi atau mengubah meja peserta sedia ada.' USING ERRCODE='22023';
  END IF;
  UPDATE public.perhimpunan SET jumlah_meja=table_count,peserta_semeja=seats_per_table WHERE id=event_id RETURNING * INTO event;
  FOR attendee IN SELECT k.id FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id AND k.no_meja IS NULL ORDER BY k.no_pasport LOOP
    assigned:=public.available_event_table(event_id,table_count,seats_per_table);
    IF assigned IS NULL THEN RAISE EXCEPTION 'Kapasiti meja tidak mencukupi.' USING ERRCODE='22023'; END IF;
    UPDATE public.kehadiran_peserta SET no_meja=assigned WHERE id=attendee;
  END LOOP;
  RETURN to_jsonb(event);
END $$;

CREATE OR REPLACE FUNCTION public.create_event_with_seating(
  event_title text,event_theme text,event_date date,start_time text,venue text,session_code text,
  table_count integer,seats_per_table integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE created jsonb;
BEGIN
  created:=public.create_event(event_title,event_theme,event_date,start_time,venue,session_code);
  RETURN public.set_event_seating((created->>'id')::uuid,table_count,seats_per_table);
END $$;

CREATE OR REPLACE FUNCTION public.update_event_with_seating(
  event_id uuid,event_title text,event_theme text,event_date date,start_time text,venue text,
  table_count integer,seats_per_table integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE updated jsonb;
BEGIN
  updated:=public.set_event_seating(event_id,table_count,seats_per_table);
  PERFORM public.update_event_details(event_id,event_title,event_theme,event_date,start_time,venue);
  SELECT to_jsonb(p) INTO updated FROM public.perhimpunan p WHERE p.id=event_id;
  RETURN updated;
END $$;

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
REVOKE ALL ON FUNCTION public.set_event_seating(uuid,integer,integer),
  public.create_event_with_seating(text,text,date,text,text,text,integer,integer),
  public.update_event_with_seating(uuid,text,text,date,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_event_seating(uuid,integer,integer),
  public.create_event_with_seating(text,text,date,text,text,text,integer,integer),
  public.update_event_with_seating(uuid,text,text,date,text,text,integer,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.get_passport(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_passport(text) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
