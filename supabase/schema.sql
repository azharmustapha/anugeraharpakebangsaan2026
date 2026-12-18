-- ==============================================================================
-- Skema Pangkalan Data: Majlis Pengiktirafan ARPA Tahun 2026 (PostgreSQL / Supabase)
-- Fail: supabase/schema.sql
-- ==============================================================================

-- 1. Jadual: Perhimpunan
CREATE TABLE IF NOT EXISTS perhimpunan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tajuk TEXT NOT NULL,
    tema TEXT,
    tarikh DATE NOT NULL,
    masa_mula TEXT NOT NULL,
    lokasi TEXT NOT NULL,
    penganjur TEXT NOT NULL DEFAULT 'Urus Setia Majlis Pengiktirafan ARPA',
    kod_sesi TEXT UNIQUE NOT NULL,
    status_aktif BOOLEAN DEFAULT true,
    dicipta_pada TIMESTAMPTZ DEFAULT now()
);

-- Indeks carian kod sesi
CREATE INDEX IF NOT EXISTS idx_perhimpunan_kod_sesi ON perhimpunan (kod_sesi);
CREATE INDEX IF NOT EXISTS idx_perhimpunan_status_aktif ON perhimpunan (status_aktif);

-- 2. Jadual: Kehadiran Peserta
CREATE TABLE IF NOT EXISTS kehadiran_peserta (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    perhimpunan_id UUID NOT NULL REFERENCES perhimpunan(id) ON DELETE CASCADE,
    nama_pegawai TEXT NOT NULL,
    bahagian_unit TEXT NOT NULL,
    waktu_hadir TIMESTAMPTZ DEFAULT now(),
    token_pasport TEXT UNIQUE NOT NULL,
    dicipta_pada TIMESTAMPTZ DEFAULT now()
);

-- Indeks carian pantas
CREATE INDEX IF NOT EXISTS idx_kehadiran_token ON kehadiran_peserta (token_pasport);
CREATE INDEX IF NOT EXISTS idx_kehadiran_perhimpunan ON kehadiran_peserta (perhimpunan_id);

-- 3. Jadual: Atur Cara Majlis
CREATE TABLE IF NOT EXISTS atur_cara (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    perhimpunan_id UUID NOT NULL REFERENCES perhimpunan(id) ON DELETE CASCADE,
    masa_mula TEXT,
    masa_tamat TEXT,
    tajuk_agenda TEXT NOT NULL,
    keterangan TEXT,
    turutan INTEGER NOT NULL DEFAULT 0,
    status_selesai BOOLEAN DEFAULT false,
    dicipta_pada TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_atur_cara_perhimpunan ON atur_cara (perhimpunan_id, turutan);
ALTER TABLE public.atur_cara ALTER COLUMN masa_mula DROP NOT NULL;


-- Apply together with the matching application release. Back up the database first.
-- Existing attendee records and passport tokens are preserved.
BEGIN;

LOCK TABLE public.perhimpunan, public.kehadiran_peserta, public.atur_cara IN SHARE ROW EXCLUSIVE MODE;

-- Do not silently leave a deployment-specific permissive policy in place.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND tablename IN ('perhimpunan','kehadiran_peserta','atur_cara','admin_users')
    AND policyname NOT IN (
      'Akses Bacaan Umum Perhimpunan', 'Akses Bacaan Umum Kehadiran',
      'Akses Bacaan Umum Atur Cara', 'Akses Pendaftaran Awam Kehadiran',
      'events_public_read', 'agendas_public_read', 'attendance_admin_read',
      'agenda_admin_insert', 'agenda_admin_update', 'agenda_admin_delete', 'admin_membership_self'
    )
  ) THEN
    RAISE EXCEPTION 'Polisi tambahan ditemui. Semak pg_policies sebelum migrasi.';
  END IF;
  IF to_regclass('public.pendaftaran_peserta') IS NULL AND EXISTS (
    SELECT 1 FROM public.kehadiran_peserta
    GROUP BY perhimpunan_id, upper(btrim(nama_pegawai)) HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Nama pegawai bertindih selepas normalisasi. Selesaikan tanpa memadam rekod secara automatik.';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Replace only audited policies, including prior versions of these managed policies.
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
    AND tablename IN ('perhimpunan','kehadiran_peserta','atur_cara','admin_users')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', item.policyname, item.tablename);
  END LOOP;
END;
$$;

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perhimpunan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kehadiran_peserta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.atur_cara ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid()));
$$;

REVOKE ALL ON public.admin_users, public.perhimpunan, public.kehadiran_peserta, public.atur_cara
FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.perhimpunan, public.atur_cara TO anon, authenticated;
GRANT SELECT ON public.admin_users, public.kehadiran_peserta TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.atur_cara TO authenticated;

CREATE POLICY events_public_read ON public.perhimpunan FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY agendas_public_read ON public.atur_cara FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY admin_membership_self ON public.admin_users FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));
CREATE POLICY attendance_admin_read ON public.kehadiran_peserta FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));
CREATE POLICY agenda_admin_insert ON public.atur_cara FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY agenda_admin_update ON public.atur_cara FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY agenda_admin_delete ON public.atur_cara FOR DELETE TO authenticated
USING ((SELECT public.is_admin()));

DO $$ BEGIN
  IF to_regclass('public.pendaftaran_peserta') IS NULL THEN
    CREATE UNIQUE INDEX IF NOT EXISTS attendance_normalized_name
      ON public.kehadiran_peserta (perhimpunan_id, upper(btrim(nama_pegawai)));
  END IF;
END $$;

-- Retain the newest active event; do not delete any event or attendee record.
WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY dicipta_pada DESC NULLS LAST, id DESC) AS position
  FROM public.perhimpunan WHERE status_aktif
)
UPDATE public.perhimpunan p SET status_aktif = false
FROM ranked r WHERE p.id = r.id AND r.position > 1;
CREATE UNIQUE INDEX IF NOT EXISTS one_active_event
ON public.perhimpunan ((status_aktif)) WHERE status_aktif;
ALTER TABLE public.perhimpunan ALTER COLUMN status_aktif SET DEFAULT false;

CREATE OR REPLACE FUNCTION public.register_attendance(session_code text, officer_name text, division text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  selected_event uuid;
  normalized_name text := upper(btrim(officer_name));
  normalized_code text := upper(btrim(session_code));
  normalized_division text := btrim(division);
  new_token text;
BEGIN
  IF normalized_code IS NULL OR char_length(normalized_code) NOT BETWEEN 1 AND 80
    OR normalized_name IS NULL OR char_length(normalized_name) NOT BETWEEN 1 AND 200
    OR normalized_division IS NULL OR char_length(normalized_division) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Maklumat pendaftaran tidak sah.' USING ERRCODE = '22023';
  END IF;
  -- This lock blocks session deactivation until attendance insertion commits.
  SELECT p.id INTO selected_event FROM public.perhimpunan p
  WHERE p.kod_sesi = normalized_code AND p.status_aktif FOR SHARE;
  IF selected_event IS NULL THEN
    RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE = 'P0001';
  END IF;
  new_token := 'PAS-' || gen_random_uuid()::text;
  INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,waktu_hadir)
  VALUES (selected_event, normalized_name, normalized_division, new_token, now());
  RETURN new_token;
EXCEPTION WHEN unique_violation THEN
  -- Never disclose another attendee's token or PostgreSQL constraint details.
  RAISE EXCEPTION 'Nama ini telah didaftarkan. Buka pasport yang disimpan atau hubungi urus setia.'
    USING ERRCODE = '23505';
END;
$$;

CREATE OR REPLACE FUNCTION public.get_passport(passport_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'nama_pegawai', k.nama_pegawai, 'bahagian_unit', k.bahagian_unit,
    'waktu_hadir', k.waktu_hadir, 'token_pasport', k.token_pasport,
    'perhimpunan', jsonb_build_object('tajuk', p.tajuk, 'tema', p.tema,
      'tarikh', p.tarikh, 'lokasi', p.lokasi, 'kod_sesi', p.kod_sesi)
  ) FROM public.kehadiran_peserta k
  JOIN public.perhimpunan p ON p.id = k.perhimpunan_id
  WHERE k.token_pasport = passport_token
    AND passport_token ~* '^PAS-([A-F0-9]{8}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_attendance_count(event_id uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT count(*) FROM public.kehadiran_peserta WHERE perhimpunan_id = event_id; $$;

CREATE OR REPLACE FUNCTION public.create_event(
  event_title text, event_theme text, event_date date, start_time text, venue text, session_code text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE created_event public.perhimpunan;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE = '42501';
  END IF;
  IF event_title IS NULL OR char_length(btrim(event_title)) NOT BETWEEN 1 AND 200
    OR event_date IS NULL OR venue IS NULL OR char_length(btrim(venue)) NOT BETWEEN 1 AND 200
    OR session_code IS NULL OR char_length(btrim(session_code)) NOT BETWEEN 1 AND 80
    OR char_length(coalesce(event_theme,'')) > 500
    OR start_time IS NULL OR start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' THEN
    RAISE EXCEPTION 'Maklumat sesi tidak sah.' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(20261007,1);
  UPDATE public.perhimpunan SET status_aktif = false WHERE status_aktif;
  INSERT INTO public.perhimpunan(tajuk,tema,tarikh,masa_mula,lokasi,kod_sesi,status_aktif)
  VALUES (btrim(event_title),nullif(btrim(event_theme),''),event_date,start_time::time,btrim(venue),upper(btrim(session_code)),true)
  RETURNING * INTO created_event;
  RETURN to_jsonb(created_event);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_active_event(event_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(20261007,1);
  IF event_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.perhimpunan p WHERE p.id = set_active_event.event_id
  ) THEN
    RAISE EXCEPTION 'Sesi tidak ditemui.' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.perhimpunan SET status_aktif = false WHERE status_aktif;
  IF event_id IS NOT NULL THEN
    UPDATE public.perhimpunan p SET status_aktif = true WHERE p.id = set_active_event.event_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin(), public.register_attendance(text,text,text),
  public.get_passport(text), public.get_attendance_count(uuid),
  public.create_event(text,text,date,text,text,text), public.set_active_event(uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(), public.create_event(text,text,date,text,text,text),
  public.set_active_event(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_attendance(text,text,text), public.get_passport(text),
  public.get_attendance_count(uuid) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Optional test-only demonstration: disabled on fresh installations.
-- Enable explicitly with SET app.seed_demo = true in a disposable database only.
-- Seed only an empty clean-install database. Never reactivate closed sessions.
DO $seed$
BEGIN
IF current_setting('app.seed_demo', true) = 'true' AND NOT EXISTS (SELECT 1 FROM public.perhimpunan) THEN
INSERT INTO perhimpunan (id, tajuk, tema, tarikh, masa_mula, lokasi, kod_sesi, status_aktif)
VALUES (
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    'Contoh Majlis Pengiktirafan ARPA Tahun 2026',
    'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026',
    '2026-10-27',
    '08:30:00',
    'Contoh Dewan Majlis',
    'ARPA-DEMO',
    true
)
ON CONFLICT (kod_sesi) DO NOTHING;

INSERT INTO atur_cara (perhimpunan_id, masa_mula, masa_tamat, tajuk_agenda, keterangan, turutan, status_selesai)
VALUES 
(
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    '08:00',
    '08:30',
    'Ketibaan Peserta & Pengesahan Kehadiran',
    'Contoh: imbas QR umum dan sahkan nombor KP yang telah dipradaftar',
    1,
    false
),
(
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    '08:30',
    '08:45',
    'Pembukaan Majlis',
    'Contoh aktiviti pembukaan oleh urus setia',
    2,
    false
),
(
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    '08:45',
    '09:00',
    'Bacaan Doa',
    'Contoh aktiviti dipimpin oleh wakil peserta',
    3,
    false
),
(
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    '09:00',
    '09:45',
    'Ucapan Penganjur',
    'Contoh ucapan wakil Urus Setia Majlis Pengiktirafan ARPA',
    4,
    false
),
(
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    '09:45',
    '10:15',
    'Aktiviti Bersama & Cabutan Bertuah',
    'Contoh aktiviti peserta dan roda cabutan bertuah',
    5,
    false
),
(
    'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
    '10:15',
    '10:30',
    'Fotografi & Jamuan Ringan',
    'Contoh sesi penutup majlis',
    6,
    false
)
ON CONFLICT DO NOTHING;

END IF;
END;
$seed$;


-- Apply after 202610070001_security_and_sessions.sql.
-- Public passport numbers start at 1 per assembly; private access tokens are preserved.
BEGIN;
LOCK TABLE public.perhimpunan, public.kehadiran_peserta IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS no_pasport bigint;
ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS next_passport_number bigint NOT NULL DEFAULT 1;

WITH numbered AS (
  SELECT k.id, row_number() OVER (
    PARTITION BY k.perhimpunan_id ORDER BY k.waktu_hadir NULLS LAST, k.dicipta_pada NULLS LAST, k.id
  ) + coalesce((SELECT max(existing.no_pasport) FROM public.kehadiran_peserta existing
    WHERE existing.perhimpunan_id = k.perhimpunan_id), 0) AS number
  FROM public.kehadiran_peserta k WHERE k.no_pasport IS NULL
)
UPDATE public.kehadiran_peserta k SET no_pasport = n.number FROM numbered n WHERE k.id = n.id;

ALTER TABLE public.kehadiran_peserta ALTER COLUMN no_pasport SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS unique_passport_number_per_session
  ON public.kehadiran_peserta(perhimpunan_id, no_pasport);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='positive_passport_number' AND conrelid='public.kehadiran_peserta'::regclass) THEN
    ALTER TABLE public.kehadiran_peserta ADD CONSTRAINT positive_passport_number CHECK (no_pasport > 0);
  END IF;
END $$;

UPDATE public.perhimpunan p SET next_passport_number = greatest(p.next_passport_number,
  coalesce((SELECT max(k.no_pasport) + 1 FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=p.id), 1));

CREATE OR REPLACE FUNCTION public.register_attendance(session_code text, officer_name text, division text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  selected_event uuid;
  normalized_name text := upper(btrim(officer_name));
  normalized_code text := upper(btrim(session_code));
  normalized_division text := btrim(division);
  new_token text;
  new_number bigint;
BEGIN
  IF normalized_code IS NULL OR char_length(normalized_code) NOT BETWEEN 1 AND 80
    OR normalized_name IS NULL OR char_length(normalized_name) NOT BETWEEN 1 AND 200
    OR normalized_division IS NULL OR char_length(normalized_division) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Maklumat pendaftaran tidak sah.' USING ERRCODE = '22023';
  END IF;
  -- Atomic per-session counter serializes simultaneous registrations and session closure.
  -- Failed inserts roll back this increment; deleted passports never cause number reuse.
  UPDATE public.perhimpunan p SET next_passport_number = p.next_passport_number + 1
    WHERE p.kod_sesi = normalized_code AND p.status_aktif
    RETURNING p.id, p.next_passport_number - 1 INTO selected_event, new_number;
  IF selected_event IS NULL THEN
    RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE = 'P0001';
  END IF;
  new_token := 'PAS-' || gen_random_uuid()::text;
  INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport,waktu_hadir)
    VALUES (selected_event,normalized_name,normalized_division,new_token,new_number,now());
  RETURN new_token;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nama ini telah didaftarkan. Buka pasport yang disimpan atau hubungi urus setia.' USING ERRCODE='23505';
END $$;

CREATE OR REPLACE FUNCTION public.get_passport(passport_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'nama_pegawai',k.nama_pegawai,'bahagian_unit',k.bahagian_unit,
    'waktu_hadir',k.waktu_hadir,'token_pasport',k.token_pasport,'no_pasport',k.no_pasport,
    'perhimpunan',jsonb_build_object('tajuk',p.tajuk,'tema',p.tema,
      'tarikh',p.tarikh,'lokasi',p.lokasi,'kod_sesi',p.kod_sesi)
  ) FROM public.kehadiran_peserta k JOIN public.perhimpunan p ON p.id=k.perhimpunan_id
  WHERE k.token_pasport=passport_token
    AND passport_token ~* '^PAS-([A-F0-9]{8}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.register_attendance(text,text,text), public.get_passport(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_attendance(text,text,text), public.get_passport(text) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;

-- Apply after 202610070002_passport_numbers.sql, together with the updated app.
BEGIN;
LOCK TABLE public.perhimpunan, public.kehadiran_peserta IN SHARE ROW EXCLUSIVE MODE;

-- Legacy attendance remains valid; do not invent emails or pledge acceptance.
ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS emel text;
ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS akur_janji_pada timestamptz;

-- Remove the old public entry point so consent cannot be bypassed.
DROP FUNCTION IF EXISTS public.register_attendance(text,text,text);
CREATE OR REPLACE FUNCTION public.register_attendance(
  session_code text, officer_name text, division text, email_address text, pledge_accepted boolean
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  selected_event uuid;
  normalized_name text := upper(btrim(officer_name));
  normalized_code text := upper(btrim(session_code));
  normalized_division text := btrim(division);
  normalized_email text := lower(btrim(email_address));
  new_token text;
  new_number bigint;
BEGIN
  IF normalized_code IS NULL OR char_length(normalized_code) NOT BETWEEN 1 AND 80
    OR normalized_name IS NULL OR char_length(normalized_name) NOT BETWEEN 1 AND 200
    OR normalized_division IS NULL OR char_length(normalized_division) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Maklumat pendaftaran tidak sah.' USING ERRCODE = '22023';
  END IF;
  IF normalized_email IS NULL OR char_length(normalized_email) NOT BETWEEN 1 AND 254
    OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' THEN
    RAISE EXCEPTION 'Sila masukkan alamat e-mel yang sah.' USING ERRCODE = '22023';
  END IF;
  IF pledge_accepted IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Sila tandakan kotak akur janji sebelum mendaftar masuk.' USING ERRCODE = '22023';
  END IF;
  -- Keep numbering and session closure atomic. Failed inserts roll back the counter.
  UPDATE public.perhimpunan p SET next_passport_number = p.next_passport_number + 1
    WHERE p.kod_sesi = normalized_code AND p.status_aktif
    RETURNING p.id, p.next_passport_number - 1 INTO selected_event, new_number;
  IF selected_event IS NULL THEN
    RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE = 'P0001';
  END IF;
  new_token := 'PAS-' || gen_random_uuid()::text;
  INSERT INTO public.kehadiran_peserta(
    perhimpunan_id,nama_pegawai,bahagian_unit,emel,akur_janji_pada,token_pasport,no_pasport,waktu_hadir
  ) VALUES (selected_event,normalized_name,normalized_division,normalized_email,now(),new_token,new_number,now());
  RETURN new_token;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nama ini telah didaftarkan. Buka pasport yang disimpan atau hubungi urus setia.' USING ERRCODE='23505';
END $$;

REVOKE ALL ON FUNCTION public.register_attendance(text,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_attendance(text,text,text,text,boolean) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;


-- One permanent winner history per perhimpunan, with no separate draw sessions.
BEGIN;

CREATE TABLE IF NOT EXISTS public.cabutan_pemenang (
  id uuid PRIMARY KEY,
  perhimpunan_id uuid NOT NULL REFERENCES public.perhimpunan(id) ON DELETE CASCADE,
  peserta_id uuid NOT NULL REFERENCES public.kehadiran_peserta(id),
  nama_pegawai text NOT NULL,
  bahagian_unit text NOT NULL,
  no_pasport bigint NOT NULL CHECK (no_pasport > 0),
  dicipta_pada timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT unik_pemenang_perhimpunan UNIQUE (perhimpunan_id, peserta_id)
);

CREATE INDEX IF NOT EXISTS idx_cabutan_perhimpunan
  ON public.cabutan_pemenang(perhimpunan_id, dicipta_pada DESC, id DESC);

ALTER TABLE public.cabutan_pemenang ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cabutan_pemenang FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.cabutan_pemenang TO authenticated;
DROP POLICY IF EXISTS cabutan_admin_read ON public.cabutan_pemenang;
CREATE POLICY cabutan_admin_read ON public.cabutan_pemenang FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION public.save_cabutan_winner(draw_id uuid, event_id uuid, participant_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  active_event boolean;
  participant public.kehadiran_peserta;
  winner public.cabutan_pemenang;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE = '42501';
  END IF;
  IF draw_id IS NULL OR event_id IS NULL OR participant_id IS NULL THEN
    RAISE EXCEPTION 'Maklumat cabutan tidak sah.' USING ERRCODE = '22023';
  END IF;
  -- Serialize saves and event closure; retries use the same draw ID.
  SELECT p.status_aktif INTO active_event FROM public.perhimpunan p
    WHERE p.id = event_id FOR UPDATE;
  SELECT w.* INTO winner FROM public.cabutan_pemenang w WHERE w.id = draw_id;
  IF FOUND THEN
    IF winner.perhimpunan_id <> event_id OR winner.peserta_id <> participant_id THEN
      RAISE EXCEPTION 'Maklumat cabutan tidak sepadan.' USING ERRCODE = '22023';
    END IF;
    RETURN to_jsonb(winner);
  END IF;
  IF active_event IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE = 'P0001';
  END IF;
  SELECT k.* INTO participant FROM public.kehadiran_peserta k
    WHERE k.id = participant_id AND k.perhimpunan_id = event_id FOR SHARE;
  IF NOT FOUND OR participant.no_pasport IS NULL THEN
    RAISE EXCEPTION 'Peserta cabutan tidak sah.' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.cabutan_pemenang(id, perhimpunan_id, peserta_id, nama_pegawai, bahagian_unit, no_pasport)
    VALUES (draw_id, event_id, participant_id, participant.nama_pegawai, participant.bahagian_unit, participant.no_pasport)
    RETURNING * INTO winner;
  RETURN to_jsonb(winner);
END;
$$;

REVOKE ALL ON FUNCTION public.save_cabutan_winner(uuid,uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_cabutan_winner(uuid,uuid,uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;

-- Anugerah ARPA Kebangsaan 2026: private preregistration, atomic attendance and server-selected draws.
-- Apply with the matching app release. Historical tokens, numbers and winners survive.
BEGIN;
LOCK TABLE public.perhimpunan, public.kehadiran_peserta IN SHARE ROW EXCLUSIVE MODE;

ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS penganjur text;
UPDATE public.perhimpunan SET penganjur = 'BRSA (sejarah)' WHERE penganjur IS NULL;
ALTER TABLE public.perhimpunan ALTER COLUMN penganjur SET DEFAULT 'Urus Setia Anugerah ARPA';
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
    FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id AND k.no_pasport>0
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
  UPDATE public.perhimpunan SET tajuk=btrim(event_title),tema=coalesce(nullif(btrim(event_theme),''),'Anugerah ARPA Kebangsaan 2026'),
    tarikh=event_date,masa_mula=start_time::time,lokasi=btrim(venue),penganjur='Urus Setia Anugerah ARPA' WHERE id=event_id;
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
    VALUES (btrim(event_title),coalesce(nullif(btrim(event_theme),''),'Anugerah ARPA Kebangsaan 2026'),event_date,start_time::time,
      btrim(venue),upper(btrim(session_code)),true,'Urus Setia Anugerah ARPA') RETURNING * INTO created_event;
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

-- Unchecked means eligible. Preserve existing winners, numbers and snapshots.
BEGIN;

ALTER TABLE public.pendaftaran_peserta
  ADD COLUMN IF NOT EXISTS kecuali_cabutan_slot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kecuali_cabutan_utama boolean NOT NULL DEFAULT false;
ALTER TABLE public.kehadiran_peserta
  ADD COLUMN IF NOT EXISTS kecuali_cabutan_slot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kecuali_cabutan_utama boolean NOT NULL DEFAULT false;

-- Internal trigger runs inside the existing privileged check-in RPC. It needs no
-- additional privileges and cannot be called directly by API roles.
CREATE OR REPLACE FUNCTION public.copy_participant_draw_exclusions()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.pendaftaran_id IS NOT NULL THEN
    SELECT r.kecuali_cabutan_slot,r.kecuali_cabutan_utama
      INTO NEW.kecuali_cabutan_slot,NEW.kecuali_cabutan_utama
      FROM public.pendaftaran_peserta r WHERE r.id=NEW.pendaftaran_id;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.copy_participant_draw_exclusions() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS copy_draw_exclusions ON public.kehadiran_peserta;
CREATE TRIGGER copy_draw_exclusions BEFORE INSERT ON public.kehadiran_peserta
  FOR EACH ROW EXECUTE FUNCTION public.copy_participant_draw_exclusions();

-- Match the existing admin-only RPC access model; direct writes remain revoked.
CREATE OR REPLACE FUNCTION public.set_participant_draw_exclusion(
  event_id uuid, registration_id uuid, attendance_id uuid, draw_kind text, excluded boolean
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF event_id IS NULL OR (registration_id IS NULL) = (attendance_id IS NULL)
    OR draw_kind IS NULL OR draw_kind NOT IN ('slot','utama') OR excluded IS NULL THEN
    RAISE EXCEPTION 'Tetapan pengecualian cabutan tidak sah.' USING ERRCODE='22023';
  END IF;
  -- Serialize with check-in and draws, so each draw uses a consistent setting.
  PERFORM 1 FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi tidak ditemui.' USING ERRCODE='P0002'; END IF;
  IF registration_id IS NOT NULL THEN
    UPDATE public.pendaftaran_peserta r
      SET kecuali_cabutan_slot=CASE WHEN draw_kind='slot' THEN excluded ELSE r.kecuali_cabutan_slot END,
          kecuali_cabutan_utama=CASE WHEN draw_kind='utama' THEN excluded ELSE r.kecuali_cabutan_utama END
      WHERE r.id=registration_id AND r.perhimpunan_id=event_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Peserta tidak ditemui dalam sesi ini.' USING ERRCODE='P0002'; END IF;
    UPDATE public.kehadiran_peserta k
      SET kecuali_cabutan_slot=r.kecuali_cabutan_slot,kecuali_cabutan_utama=r.kecuali_cabutan_utama
      FROM public.pendaftaran_peserta r
      WHERE r.id=registration_id AND k.pendaftaran_id=r.id AND k.perhimpunan_id=event_id;
  ELSE
    UPDATE public.kehadiran_peserta k
      SET kecuali_cabutan_slot=CASE WHEN draw_kind='slot' THEN excluded ELSE k.kecuali_cabutan_slot END,
          kecuali_cabutan_utama=CASE WHEN draw_kind='utama' THEN excluded ELSE k.kecuali_cabutan_utama END
      WHERE k.id=attendance_id AND k.perhimpunan_id=event_id AND k.pendaftaran_id IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Rekod kehadiran lama tidak ditemui dalam sesi ini.' USING ERRCODE='P0002'; END IF;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_participant_draw_exclusion(uuid,uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_participant_draw_exclusion(uuid,uuid,uuid,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.draw_cabutan_winner(draw_id uuid, event_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE active boolean; saved public.cabutan_permohonan; candidates jsonb; selected uuid;
  participant public.kehadiran_peserta; winner public.cabutan_pemenang; result jsonb; main_draw boolean; draw_count bigint;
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
  -- Prize countdown: Slot 1 164-86, Slot 2 85-11, main prizes 10-1.
  SELECT count(*) INTO draw_count FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id;
  IF draw_count >= 164 THEN RAISE EXCEPTION 'Semua 164 hadiah telah dicabut.' USING ERRCODE='P0001'; END IF;
  main_draw := draw_count >= 154;
  SELECT jsonb_agg(jsonb_build_object('id',k.id,'no_pasport',k.no_pasport) ORDER BY k.no_pasport) INTO candidates
    FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id AND k.no_pasport>0
      AND NOT (CASE WHEN main_draw THEN k.kecuali_cabutan_utama ELSE k.kecuali_cabutan_slot END)
      AND NOT EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.peserta_id=k.id);
  IF candidates IS NULL THEN RAISE EXCEPTION 'Tiada peserta layak untuk cabutan.' USING ERRCODE='P0002'; END IF;
  SELECT (value->>'id')::uuid INTO selected FROM jsonb_array_elements(candidates) ORDER BY random() LIMIT 1;
  SELECT k.* INTO participant FROM public.kehadiran_peserta k WHERE k.id=selected;
  INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport)
    VALUES (draw_id,event_id,participant.id,participant.nama_pegawai,participant.bahagian_unit,participant.no_pasport)
    RETURNING * INTO winner;
  result := jsonb_build_object('winner',to_jsonb(winner),'candidates',candidates,'drawIndex',draw_count);
  INSERT INTO public.cabutan_permohonan(id,perhimpunan_id,keputusan) VALUES (draw_id,event_id,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.draw_cabutan_winner(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.draw_cabutan_winner(uuid,uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;


-- Supabase owns realtime.messages. The guard also supports standalone Postgres
-- installations that use polling without the Realtime service.
DO $policies$
BEGIN
  IF to_regclass('realtime.messages') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS cabutan_admin_receive ON realtime.messages';
    EXECUTE 'DROP POLICY IF EXISTS cabutan_admin_send ON realtime.messages';
    EXECUTE $sql$CREATE POLICY cabutan_admin_receive ON realtime.messages
      FOR SELECT TO authenticated USING (
        public.is_admin() AND extension = 'broadcast' AND
        (SELECT realtime.topic()) ~ '^cabutan:[a-f0-9-]{36}$'
      )$sql$;
    EXECUTE $sql$CREATE POLICY cabutan_admin_send ON realtime.messages
      FOR INSERT TO authenticated WITH CHECK (
        public.is_admin() AND extension = 'broadcast' AND
        (SELECT realtime.topic()) ~ '^cabutan:[a-f0-9-]{36}$'
      )$sql$;
  END IF;
END $policies$;

-- Keep every draw attempt; resolving an absent winner releases only its prize.
BEGIN;
ALTER TABLE public.cabutan_pemenang
  ADD COLUMN IF NOT EXISTS nombor_hadiah integer CHECK (nombor_hadiah BETWEEN 1 AND 174),
  ADD COLUMN IF NOT EXISTS status_pemenang text NOT NULL DEFAULT 'disahkan'
    CHECK (status_pemenang IN ('menunggu','disahkan','tidak_hadir'));

WITH ordered AS (
  SELECT id, row_number() OVER (PARTITION BY perhimpunan_id ORDER BY dicipta_pada,id) AS position
  FROM public.cabutan_pemenang
)
UPDATE public.cabutan_pemenang w SET nombor_hadiah=CASE WHEN o.position<=164 THEN 10+o.position ELSE 175-o.position END
FROM ordered o WHERE o.id=w.id AND o.position<=174 AND w.nombor_hadiah IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS cabutan_one_active_prize
  ON public.cabutan_pemenang(perhimpunan_id,nombor_hadiah)
  WHERE nombor_hadiah IS NOT NULL AND status_pemenang<>'tidak_hadir';

-- Internal helper: wrappers retain the existing API and add explicit main prizes.
CREATE OR REPLACE FUNCTION public.perform_cabutan_draw(draw_id uuid,event_id uuid,requested_prize integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE active boolean; saved public.cabutan_permohonan; candidates jsonb; selected uuid;
  participant public.kehadiran_peserta; winner public.cabutan_pemenang; result jsonb;
  draw_count bigint; prize integer;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF draw_id IS NULL OR event_id IS NULL OR (requested_prize IS NOT NULL AND requested_prize NOT BETWEEN 1 AND 10) THEN
    RAISE EXCEPTION 'Maklumat cabutan tidak sah.' USING ERRCODE='22023';
  END IF;
  SELECT p.status_aktif INTO active FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  SELECT r.* INTO saved FROM public.cabutan_permohonan r WHERE r.id=draw_id;
  IF FOUND THEN
    SELECT w.* INTO winner FROM public.cabutan_pemenang w WHERE w.id=draw_id;
    IF saved.perhimpunan_id<>event_id OR (requested_prize IS NOT NULL AND winner.nombor_hadiah IS DISTINCT FROM requested_prize) THEN
      RAISE EXCEPTION 'Maklumat cabutan tidak sepadan.' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_set(saved.keputusan,'{winner}',to_jsonb(winner));
  END IF;
  IF active IS DISTINCT FROM true THEN RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE='P0001'; END IF;
  IF EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.status_pemenang='menunggu') THEN
    RAISE EXCEPTION 'Sahkan kehadiran pemenang utama sebelum cabutan seterusnya.' USING ERRCODE='P0001';
  END IF;
  SELECT count(*) INTO draw_count FROM public.cabutan_pemenang w
    WHERE w.perhimpunan_id=event_id AND w.status_pemenang<>'tidak_hadir';
  IF draw_count>=174 THEN RAISE EXCEPTION 'Semua 174 hadiah telah dicabut.' USING ERRCODE='P0001'; END IF;
  -- Explicit prize identity wins; NULL supports historical imports.
  WITH ordered AS (
    SELECT w.nombor_hadiah,row_number() OVER (ORDER BY w.dicipta_pada,w.id)::integer AS position
    FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.status_pemenang<>'tidak_hadir'
  ), occupied AS (
    SELECT coalesce(nombor_hadiah,CASE WHEN position<=164 THEN 10+position ELSE 175-position END) AS number FROM ordered
  )
  SELECT min(n) INTO prize FROM generate_series(11,174) n
    WHERE NOT EXISTS (SELECT 1 FROM occupied o WHERE o.number=n);
  IF requested_prize IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.nombor_hadiah=requested_prize AND w.status_pemenang='tidak_hadir')
    AND NOT EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.nombor_hadiah=requested_prize AND w.status_pemenang<>'tidak_hadir') THEN
    -- Finish an outstanding main-prize redraw from the old programme first.
    prize := requested_prize;
  ELSIF prize IS NOT NULL THEN
    IF requested_prize IS NOT NULL THEN RAISE EXCEPTION 'Lengkapkan Slot 1 dan Slot 2 dahulu.' USING ERRCODE='P0001'; END IF;
  ELSE
    WITH ordered AS (
      SELECT w.nombor_hadiah,row_number() OVER (ORDER BY w.dicipta_pada,w.id)::integer AS position
      FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.status_pemenang<>'tidak_hadir'
    ), occupied AS (
      SELECT coalesce(nombor_hadiah,CASE WHEN position<=164 THEN 10+position ELSE 175-position END) AS number FROM ordered
    )
    SELECT max(n) INTO prize FROM generate_series(1,10) n
      WHERE (requested_prize IS NULL OR n=requested_prize) AND NOT EXISTS (SELECT 1 FROM occupied o WHERE o.number=n);
    IF prize IS NULL THEN RAISE EXCEPTION 'Hadiah ini sudah mempunyai pemenang yang disahkan.' USING ERRCODE='P0001'; END IF;
  END IF;
  SELECT jsonb_agg(jsonb_build_object('id',k.id,'no_pasport',k.no_pasport) ORDER BY k.no_pasport) INTO candidates
    FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id AND k.no_pasport>0
      AND NOT (CASE WHEN prize<=10 THEN k.kecuali_cabutan_utama ELSE k.kecuali_cabutan_slot END)
      AND NOT EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.peserta_id=k.id);
  IF candidates IS NULL THEN RAISE EXCEPTION 'Tiada peserta layak untuk cabutan.' USING ERRCODE='P0002'; END IF;
  SELECT (value->>'id')::uuid INTO selected FROM jsonb_array_elements(candidates) ORDER BY random() LIMIT 1;
  SELECT k.* INTO participant FROM public.kehadiran_peserta k WHERE k.id=selected;
  INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport,nombor_hadiah,status_pemenang)
    VALUES (draw_id,event_id,participant.id,participant.nama_pegawai,participant.bahagian_unit,participant.no_pasport,
      prize,CASE WHEN prize<=10 THEN 'menunggu' ELSE 'disahkan' END) RETURNING * INTO winner;
  result := jsonb_build_object('winner',to_jsonb(winner),'candidates',candidates,'drawIndex',CASE WHEN prize>10 THEN prize-11 ELSE 174-prize END);
  INSERT INTO public.cabutan_permohonan(id,perhimpunan_id,keputusan) VALUES (draw_id,event_id,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.perform_cabutan_draw(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.draw_cabutan_winner(draw_id uuid,event_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.perform_cabutan_draw(draw_id,event_id,NULL)
$$;
REVOKE ALL ON FUNCTION public.draw_cabutan_winner(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.draw_cabutan_winner(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.draw_main_prize(draw_id uuid,event_id uuid,prize_number integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF prize_number IS NULL THEN RAISE EXCEPTION 'Pilih hadiah utama 10 hingga 1.' USING ERRCODE='22023'; END IF;
  RETURN public.perform_cabutan_draw(draw_id,event_id,prize_number);
END $$;
REVOKE ALL ON FUNCTION public.draw_main_prize(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.draw_main_prize(uuid,uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.resolve_main_prize(draw_id uuid,event_id uuid,attended boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE winner public.cabutan_pemenang; desired text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF draw_id IS NULL OR event_id IS NULL OR attended IS NULL THEN RAISE EXCEPTION 'Maklumat pemenang tidak sah.' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  SELECT w.* INTO winner FROM public.cabutan_pemenang w WHERE w.id=draw_id AND w.perhimpunan_id=event_id FOR UPDATE;
  IF NOT FOUND OR winner.nombor_hadiah IS NULL OR winner.nombor_hadiah>10 THEN RAISE EXCEPTION 'Pemenang utama tidak ditemui.' USING ERRCODE='P0002'; END IF;
  desired := CASE WHEN attended THEN 'disahkan' ELSE 'tidak_hadir' END;
  IF winner.status_pemenang=desired THEN RETURN to_jsonb(winner); END IF;
  IF winner.status_pemenang<>'menunggu' THEN RAISE EXCEPTION 'Keputusan kehadiran ini telah disimpan.' USING ERRCODE='P0001'; END IF;
  UPDATE public.cabutan_pemenang SET status_pemenang=desired WHERE id=draw_id RETURNING * INTO winner;
  RETURN to_jsonb(winner);
END $$;
REVOKE ALL ON FUNCTION public.resolve_main_prize(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_main_prize(uuid,uuid,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;

-- Keep legacy division/email imports while storing the new Excel fields separately.
BEGIN;
ALTER TABLE public.pendaftaran_peserta ADD COLUMN IF NOT EXISTS jawatan text;
ALTER TABLE public.pendaftaran_peserta ADD COLUMN IF NOT EXISTS no_telefon_bimbit text;
ALTER TABLE public.pendaftaran_peserta ALTER COLUMN bahagian_unit SET DEFAULT '';
ALTER TABLE public.pendaftaran_peserta DROP CONSTRAINT IF EXISTS pendaftaran_peserta_bahagian_unit_check;
ALTER TABLE public.pendaftaran_peserta DROP CONSTRAINT IF EXISTS preregistration_contact_details;
-- Final optional-field constraints are installed below.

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
    division := coalesce(btrim(item->>'bahagian_unit'),'');
    IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'nama_pegawai') IS DISTINCT FROM 'string'
      OR char_length(btrim(item->>'nama_pegawai')) NOT BETWEEN 1 AND 200
      OR jsonb_typeof(item->'no_kp') IS DISTINCT FROM 'string'
      OR (item ? 'bahagian_unit' AND jsonb_typeof(item->'bahagian_unit') IS DISTINCT FROM 'string')
      OR char_length(division)>200 OR (division='' AND job IS NULL)
      OR (item ? 'emel' AND jsonb_typeof(item->'emel') NOT IN ('string','null'))
      OR (item ? 'jawatan' AND jsonb_typeof(item->'jawatan') NOT IN ('string','null'))
      OR (item ? 'no_telefon_bimbit' AND jsonb_typeof(item->'no_telefon_bimbit') NOT IN ('string','null'))
      OR (job IS NOT NULL AND (char_length(job)>200 OR phone IS NULL))
      OR (phone IS NOT NULL AND (job IS NULL OR char_length(phone)>30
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
      coalesce(btrim(value->>'bahagian_unit'),''),nullif(lower(btrim(value->>'emel')),''),
      nullif(btrim(value->>'jawatan'),''),nullif(btrim(value->>'no_telefon_bimbit'),''),auth.uid()
    FROM jsonb_array_elements(participants);
  GET DIAGNOSTICS imported = ROW_COUNT;
  RETURN imported;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP berulang dalam senarai atau telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;

-- Replace the old signature rather than exposing ambiguous RPC overloads.
DROP FUNCTION IF EXISTS public.update_preregistered_participant(uuid,text,text,text,text);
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
  job := nullif(btrim(coalesce(job_title,registration.jawatan)),'');
  phone := nullif(btrim(coalesce(mobile_number,registration.no_telefon_bimbit)),'');
  IF officer_name IS NULL OR char_length(btrim(officer_name)) NOT BETWEEN 1 AND 200
    OR division IS NULL OR char_length(btrim(division))>200 OR (btrim(division)='' AND job IS NULL)
    OR (job IS NOT NULL AND (char_length(job)>200 OR phone IS NULL))
    OR (phone IS NOT NULL AND (job IS NULL OR char_length(phone)>30
      OR phone !~ '^\+?[0-9][0-9[:space:]()-]*$' OR char_length(regexp_replace(phone,'[^0-9]','','g'))<7))
    OR (normalized_email IS NOT NULL AND (char_length(normalized_email)>254 OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$')) THEN
    RAISE EXCEPTION 'Maklumat peserta tidak sah.' USING ERRCODE='22023';
  END IF;
  IF registration.no_kp<>normalized_ic AND EXISTS (SELECT 1 FROM public.kehadiran_peserta WHERE pendaftaran_id=registration_id) THEN
    RAISE EXCEPTION 'Nombor KP tidak boleh ditukar selepas kehadiran disahkan.' USING ERRCODE='22023';
  END IF;
  UPDATE public.pendaftaran_peserta SET nama_pegawai=upper(btrim(officer_name)),no_kp=normalized_ic,
    bahagian_unit=btrim(division),emel=normalized_email,jawatan=job,no_telefon_bimbit=phone WHERE id=registration_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;
REVOKE ALL ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.preregister_participants(uuid,jsonb),
  public.update_preregistered_participant(uuid,text,text,text,text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;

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
-- Configurable ordinary draws. Historical prizes and request snapshots stay intact.
BEGIN;
ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS jumlah_cabutan integer
  CHECK (jumlah_cabutan BETWEEN 1 AND 10000);

CREATE OR REPLACE FUNCTION public.set_draw_total(event_id uuid,winner_total integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE event public.perhimpunan; completed bigint;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF winner_total IS NULL OR winner_total NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Masukkan jumlah cabutan antara 1 hingga 10000.' USING ERRCODE='22023';
  END IF;
  SELECT p.* INTO event FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  IF NOT FOUND OR event.status_aktif IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE='P0001';
  END IF;
  SELECT count(*) INTO completed FROM public.cabutan_pemenang w
    WHERE w.perhimpunan_id=event_id AND w.status_pemenang<>'tidak_hadir';
  IF winner_total<completed THEN
    RAISE EXCEPTION 'Jumlah tidak boleh kurang daripada bilangan pemenang sedia ada (%).',completed USING ERRCODE='22023';
  END IF;
  UPDATE public.perhimpunan SET jumlah_cabutan=winner_total WHERE id=event_id RETURNING * INTO event;
  RETURN to_jsonb(event);
END $$;
REVOKE ALL ON FUNCTION public.set_draw_total(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_draw_total(uuid,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.draw_simple_winner(draw_id uuid,event_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE event public.perhimpunan; saved public.cabutan_permohonan; winner public.cabutan_pemenang;
  participant public.kehadiran_peserta; candidates jsonb; selected uuid; completed bigint; result jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF draw_id IS NULL OR event_id IS NULL THEN RAISE EXCEPTION 'Maklumat cabutan tidak sah.' USING ERRCODE='22023'; END IF;
  SELECT p.* INTO event FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  SELECT r.* INTO saved FROM public.cabutan_permohonan r WHERE r.id=draw_id;
  IF FOUND THEN
    IF saved.perhimpunan_id<>event_id THEN RAISE EXCEPTION 'Maklumat cabutan tidak sepadan.' USING ERRCODE='22023'; END IF;
    SELECT w.* INTO winner FROM public.cabutan_pemenang w WHERE w.id=draw_id;
    RETURN jsonb_set(saved.keputusan,'{winner}',to_jsonb(winner));
  END IF;
  IF event.status_aktif IS DISTINCT FROM true THEN RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE='P0001'; END IF;
  IF event.jumlah_cabutan IS NULL THEN RAISE EXCEPTION 'Tetapkan jumlah cabutan dahulu.' USING ERRCODE='P0001'; END IF;
  IF EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.status_pemenang='menunggu') THEN
    RAISE EXCEPTION 'Sahkan pemenang terdahulu sebelum meneruskan.' USING ERRCODE='P0001';
  END IF;
  SELECT count(*) INTO completed FROM public.cabutan_pemenang w
    WHERE w.perhimpunan_id=event_id AND w.status_pemenang<>'tidak_hadir';
  IF completed>=event.jumlah_cabutan THEN RAISE EXCEPTION 'Semua % cabutan telah selesai.',event.jumlah_cabutan USING ERRCODE='P0001'; END IF;
  SELECT jsonb_agg(jsonb_build_object('id',k.id,'no_pasport',k.no_pasport) ORDER BY k.no_pasport) INTO candidates
    FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id AND k.no_pasport>0
    AND NOT k.kecuali_cabutan_slot
    AND NOT EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.peserta_id=k.id);
  IF candidates IS NULL THEN RAISE EXCEPTION 'Tiada peserta layak untuk cabutan.' USING ERRCODE='P0002'; END IF;
  SELECT (value->>'id')::uuid INTO selected FROM jsonb_array_elements(candidates) ORDER BY random() LIMIT 1;
  SELECT k.* INTO participant FROM public.kehadiran_peserta k WHERE k.id=selected;
  INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport,status_pemenang)
    VALUES (draw_id,event_id,participant.id,participant.nama_pegawai,participant.bahagian_unit,participant.no_pasport,'disahkan') RETURNING * INTO winner;
  result := jsonb_build_object('winner',to_jsonb(winner),'candidates',candidates,'drawIndex',completed);
  INSERT INTO public.cabutan_permohonan(id,perhimpunan_id,keputusan) VALUES (draw_id,event_id,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.draw_simple_winner(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.draw_simple_winner(uuid,uuid) TO authenticated;

-- Once configured, old admin tabs must not bypass the new quota.
DO $$ BEGIN
  IF to_regprocedure('public.perform_legacy_cabutan_draw(uuid,uuid,integer)') IS NULL THEN
    ALTER FUNCTION public.perform_cabutan_draw(uuid,uuid,integer) RENAME TO perform_legacy_cabutan_draw;
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.perform_cabutan_draw(draw_id uuid,event_id uuid,requested_prize integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE configured integer;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  SELECT p.jumlah_cabutan INTO configured FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  IF configured IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.cabutan_permohonan r WHERE r.id=draw_id AND r.perhimpunan_id=event_id) THEN
      RETURN public.draw_simple_winner(draw_id,event_id);
    END IF;
    IF requested_prize IS NOT NULL THEN RAISE EXCEPTION 'Sesi ini menggunakan cabutan biasa. Muat semula skrin cabutan.' USING ERRCODE='P0001'; END IF;
    RETURN public.draw_simple_winner(draw_id,event_id);
  END IF;
  RETURN public.perform_legacy_cabutan_draw(draw_id,event_id,requested_prize);
END $$;
REVOKE ALL ON FUNCTION public.perform_cabutan_draw(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.perform_legacy_cabutan_draw(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;

-- Persistent random table allocation, serialized with check-in on the event row.
BEGIN;
ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS jumlah_meja integer
  CHECK (jumlah_meja BETWEEN 1 AND 10000);
ALTER TABLE public.perhimpunan ADD COLUMN IF NOT EXISTS peserta_semeja integer
  CHECK (peserta_semeja BETWEEN 1 AND 1000);
ALTER TABLE public.kehadiran_peserta ADD COLUMN IF NOT EXISTS no_meja integer CHECK (no_meja > 0);
CREATE INDEX IF NOT EXISTS attendance_event_table ON public.kehadiran_peserta(perhimpunan_id,no_meja);

-- Text comparison keeps this file re-runnable after no_meja became a text label (20261208).
CREATE OR REPLACE FUNCTION public.available_event_table(event_id uuid, table_count integer, seats_per_table integer)
RETURNS integer LANGUAGE sql VOLATILE SET search_path = '' AS $$
  SELECT t.number FROM generate_series(1,table_count) AS t(number)
  LEFT JOIN (SELECT k.no_meja,count(*) AS occupied FROM public.kehadiran_peserta k
    WHERE k.perhimpunan_id=event_id GROUP BY k.no_meja) AS used ON used.no_meja::text=t.number::text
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
-- Unified lucky draw exclusion. Keep legacy storage for compatibility and history.
BEGIN;

CREATE OR REPLACE FUNCTION public.set_lucky_draw_exclusion(
  event_id uuid, registration_id uuid, attendance_id uuid, excluded boolean
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  -- Both updates share one transaction and the existing event lock. A failure
  -- rolls back both flags, including the linked attendance record.
  PERFORM public.set_participant_draw_exclusion(event_id,registration_id,attendance_id,'slot',excluded);
  PERFORM public.set_participant_draw_exclusion(event_id,registration_id,attendance_id,'utama',excluded);
END $$;
REVOKE ALL ON FUNCTION public.set_lucky_draw_exclusion(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_lucky_draw_exclusion(uuid,uuid,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.draw_simple_winner(draw_id uuid,event_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE event public.perhimpunan; saved public.cabutan_permohonan; winner public.cabutan_pemenang;
  participant public.kehadiran_peserta; candidates jsonb; selected uuid; completed bigint; result jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  IF draw_id IS NULL OR event_id IS NULL THEN RAISE EXCEPTION 'Maklumat cabutan tidak sah.' USING ERRCODE='22023'; END IF;
  SELECT p.* INTO event FROM public.perhimpunan p WHERE p.id=event_id FOR UPDATE;
  SELECT r.* INTO saved FROM public.cabutan_permohonan r WHERE r.id=draw_id;
  IF FOUND THEN
    IF saved.perhimpunan_id<>event_id THEN RAISE EXCEPTION 'Maklumat cabutan tidak sepadan.' USING ERRCODE='22023'; END IF;
    SELECT w.* INTO winner FROM public.cabutan_pemenang w WHERE w.id=draw_id;
    RETURN jsonb_set(saved.keputusan,'{winner}',to_jsonb(winner));
  END IF;
  IF event.status_aktif IS DISTINCT FROM true THEN RAISE EXCEPTION 'Sesi tidak aktif atau telah ditutup.' USING ERRCODE='P0001'; END IF;
  IF event.jumlah_cabutan IS NULL THEN RAISE EXCEPTION 'Tetapkan jumlah cabutan dahulu.' USING ERRCODE='P0001'; END IF;
  IF EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.status_pemenang='menunggu') THEN
    RAISE EXCEPTION 'Sahkan pemenang terdahulu sebelum meneruskan.' USING ERRCODE='P0001';
  END IF;
  SELECT count(*) INTO completed FROM public.cabutan_pemenang w
    WHERE w.perhimpunan_id=event_id AND w.status_pemenang<>'tidak_hadir';
  IF completed>=event.jumlah_cabutan THEN RAISE EXCEPTION 'Semua % cabutan telah selesai.',event.jumlah_cabutan USING ERRCODE='P0001'; END IF;
  SELECT jsonb_agg(jsonb_build_object('id',k.id,'no_pasport',k.no_pasport) ORDER BY k.no_pasport) INTO candidates
    FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=event_id AND k.no_pasport>0
    AND NOT (k.kecuali_cabutan_slot OR k.kecuali_cabutan_utama)
    AND NOT EXISTS (SELECT 1 FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.peserta_id=k.id);
  IF candidates IS NULL THEN RAISE EXCEPTION 'Tiada peserta layak untuk cabutan.' USING ERRCODE='P0002'; END IF;
  SELECT (value->>'id')::uuid INTO selected FROM jsonb_array_elements(candidates) ORDER BY random() LIMIT 1;
  SELECT k.* INTO participant FROM public.kehadiran_peserta k WHERE k.id=selected;
  INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport,status_pemenang)
    VALUES (draw_id,event_id,participant.id,participant.nama_pegawai,participant.bahagian_unit,participant.no_pasport,'disahkan') RETURNING * INTO winner;
  result := jsonb_build_object('winner',to_jsonb(winner),'candidates',candidates,'drawIndex',completed);
  INSERT INTO public.cabutan_permohonan(id,perhimpunan_id,keputusan) VALUES (draw_id,event_id,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.draw_simple_winner(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.draw_simple_winner(uuid,uuid) TO authenticated;


NOTIFY pgrst,'reload schema';
COMMIT;

-- Explicit policies for every persistent application table.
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

-- Shared distributed rate limits and account lockouts.
BEGIN;
CREATE SCHEMA IF NOT EXISTS security_private;
REVOKE ALL ON SCHEMA security_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS security_private.server_keys(name text PRIMARY KEY,key_hash text NOT NULL CHECK(key_hash ~ '^[a-f0-9]{64}$'));
CREATE TABLE IF NOT EXISTS security_private.rate_windows(
  bucket text NOT NULL,subject_hash text NOT NULL,started_at timestamptz NOT NULL,requests integer NOT NULL,
  PRIMARY KEY(bucket,subject_hash));
CREATE INDEX IF NOT EXISTS rate_windows_expiry ON security_private.rate_windows(started_at);
CREATE TABLE IF NOT EXISTS security_private.login_accounts(
  email_hash text PRIMARY KEY,failures integer NOT NULL DEFAULT 0,window_started timestamptz NOT NULL,
  locked_until timestamptz,attempt_id uuid,attempt_until timestamptz);
ALTER TABLE security_private.server_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_private.rate_windows ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_private.login_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA security_private FROM PUBLIC,anon,authenticated;
DROP POLICY IF EXISTS server_keys_deny ON security_private.server_keys;
CREATE POLICY server_keys_deny ON security_private.server_keys AS RESTRICTIVE FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
DROP POLICY IF EXISTS rate_windows_deny ON security_private.rate_windows;
CREATE POLICY rate_windows_deny ON security_private.rate_windows AS RESTRICTIVE FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
DROP POLICY IF EXISTS login_accounts_deny ON security_private.login_accounts;
CREATE POLICY login_accounts_deny ON security_private.login_accounts AS RESTRICTIVE FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);

CREATE OR REPLACE FUNCTION security_private.require_gateway() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE supplied text;
BEGIN
  supplied:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'x-app-security-key';
  IF supplied IS NULL OR NOT EXISTS(SELECT 1 FROM security_private.server_keys
    WHERE name='app' AND key_hash=encode(sha256(convert_to(supplied,'UTF8')),'hex')) THEN
    RAISE EXCEPTION 'Application gateway required' USING ERRCODE='42501';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.security_gate(action text,subject text,policy_name text DEFAULT NULL,
  attempt uuid DEFAULT NULL,outcome text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cap integer; seconds integer; count_now integer; start_at timestamptz;
  at_time timestamptz:=clock_timestamp(); account security_private.login_accounts; next_attempt uuid;
BEGIN
  PERFORM security_private.require_gateway();
  IF subject IS NULL OR subject !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid subject' USING ERRCODE='22023'; END IF;
  IF action='consume' THEN
    SELECT limits.n,limits.s INTO cap,seconds FROM (VALUES
      ('api',1200,60),('login_ip',20,900),('check_in_ip',600,60),('check_in_identity',10,900),
      ('passport_ip',600,60),('draw_connect',30,60),('draw_send',120,60),('logout_ip',30,900)
    ) limits(name,n,s) WHERE limits.name=policy_name;
    IF cap IS NULL THEN RAISE EXCEPTION 'Invalid policy' USING ERRCODE='22023'; END IF;
    INSERT INTO security_private.rate_windows AS w(bucket,subject_hash,started_at,requests)
      VALUES(policy_name,subject,at_time,1)
    ON CONFLICT(bucket,subject_hash) DO UPDATE SET
      requests=CASE WHEN w.started_at+make_interval(secs=>seconds)<=at_time THEN 1 ELSE least(w.requests+1,cap+1) END,
      started_at=CASE WHEN w.started_at+make_interval(secs=>seconds)<=at_time THEN at_time ELSE w.started_at END
    RETURNING requests,started_at INTO count_now,start_at;
    IF random()<0.01 THEN
      DELETE FROM security_private.rate_windows WHERE started_at<at_time-interval '1 day';
      DELETE FROM security_private.login_accounts WHERE window_started<at_time-interval '1 day'
        AND coalesce(locked_until,at_time)<=at_time AND coalesce(attempt_until,at_time)<=at_time;
    END IF;
    RETURN jsonb_build_object('allowed',count_now<=cap,'limit',cap,'remaining',greatest(0,cap-count_now),
      'retryAfter',greatest(1,ceil(extract(epoch FROM start_at+make_interval(secs=>seconds)-at_time))::integer));
  ELSIF action='login_begin' THEN
    INSERT INTO security_private.login_accounts(email_hash,window_started) VALUES(subject,at_time) ON CONFLICT DO NOTHING;
    SELECT * INTO account FROM security_private.login_accounts WHERE email_hash=subject FOR UPDATE;
    IF account.locked_until>at_time THEN
      RETURN jsonb_build_object('allowed',false,'reason','locked','retryAfter',greatest(1,ceil(extract(epoch FROM account.locked_until-at_time))::integer));
    END IF;
    IF account.attempt_until>at_time THEN
      RETURN jsonb_build_object('allowed',false,'reason','busy','retryAfter',1);
    END IF;
    next_attempt:=gen_random_uuid();
    UPDATE security_private.login_accounts SET
      failures=CASE WHEN window_started+interval '15 minutes'<=at_time OR locked_until IS NOT NULL THEN 0 ELSE failures END,
      window_started=CASE WHEN window_started+interval '15 minutes'<=at_time OR locked_until IS NOT NULL THEN at_time ELSE window_started END,
      locked_until=NULL,attempt_id=next_attempt,attempt_until=at_time+interval '25 seconds'
      WHERE email_hash=subject;
    RETURN jsonb_build_object('allowed',true,'attempt',next_attempt);
  ELSIF action='login_finish' THEN
    IF outcome NOT IN ('success','failure','ignored') OR outcome IS NULL THEN RAISE EXCEPTION 'Invalid outcome' USING ERRCODE='22023'; END IF;
    SELECT * INTO account FROM security_private.login_accounts WHERE email_hash=subject FOR UPDATE;
    IF NOT FOUND OR attempt IS NULL OR account.attempt_id IS DISTINCT FROM attempt OR account.attempt_until<at_time THEN
      RETURN jsonb_build_object('allowed',false,'reason','stale');
    END IF;
    count_now:=CASE WHEN outcome='success' THEN 0 WHEN outcome='failure' THEN account.failures+1 ELSE account.failures END;
    UPDATE security_private.login_accounts SET failures=least(count_now,10),
      locked_until=CASE WHEN count_now>=10 THEN at_time+interval '15 minutes' ELSE NULL END,
      window_started=CASE WHEN outcome='success' THEN at_time ELSE window_started END,
      attempt_id=NULL,attempt_until=NULL WHERE email_hash=subject;
    RETURN jsonb_build_object('allowed',true,'locked',count_now>=10,'retryAfter',CASE WHEN count_now>=10 THEN 900 ELSE 0 END);
  END IF;
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
END $$;

CREATE OR REPLACE FUNCTION security_private.access_token_hook(event jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE email text;
BEGIN
  -- Refreshes retain existing legitimate sessions; lockouts deny new password logins.
  IF event->>'authentication_method'='password' THEN
    SELECT lower(btrim(u.email)) INTO email FROM auth.users u WHERE u.id=(event->>'user_id')::uuid;
    IF EXISTS(SELECT 1 FROM security_private.login_accounts WHERE
      email_hash=encode(sha256(convert_to(email,'UTF8')),'hex') AND locked_until>clock_timestamp()) THEN
      RETURN jsonb_build_object('error',jsonb_build_object('http_code',429,'message','Too many login attempts. Try again later.'));
    END IF;
  END IF;
  RETURN jsonb_build_object('claims',event->'claims');
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA security_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.security_gate(text,text,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.security_gate(text,text,text,uuid,text) TO anon,authenticated;
GRANT USAGE ON SCHEMA security_private TO anon,authenticated;
GRANT EXECUTE ON FUNCTION security_private.require_gateway() TO anon,authenticated;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN
    GRANT USAGE ON SCHEMA security_private TO service_role;
    GRANT EXECUTE ON FUNCTION security_private.require_gateway() TO service_role;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='supabase_auth_admin') THEN
    GRANT USAGE ON SCHEMA security_private TO supabase_auth_admin;
    GRANT EXECUTE ON FUNCTION security_private.access_token_hook(jsonb) TO supabase_auth_admin;
  END IF;
END $$;

-- Activate the Data API gateway requirement only AFTER deploying the server
-- capability to every application instance; see enable-rate-limit-gateway.sql.
NOTIFY pgrst,'reload schema';
COMMIT;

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

-- Event-night rate limits (16 Dis 2026 load test).
-- Guests in the hall often share one public IP (venue Wi-Fi, carrier NAT). With 600
-- check-ins and 1,200 API calls per IP per minute, 40-48% of check-ins on a shared
-- address were refused (HTTP 429) in testing. Raise the per-IP budgets five-fold;
-- per-identity (10 per 15 min) and login limits are unchanged. Function body is
-- otherwise identical to 20261204021421_shared_rate_limits.sql.
BEGIN;
CREATE OR REPLACE FUNCTION public.security_gate(action text,subject text,policy_name text DEFAULT NULL,
  attempt uuid DEFAULT NULL,outcome text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cap integer; seconds integer; count_now integer; start_at timestamptz;
  at_time timestamptz:=clock_timestamp(); account security_private.login_accounts; next_attempt uuid;
BEGIN
  PERFORM security_private.require_gateway();
  IF subject IS NULL OR subject !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid subject' USING ERRCODE='22023'; END IF;
  IF action='consume' THEN
    SELECT limits.n,limits.s INTO cap,seconds FROM (VALUES
      ('api',6000,60),('login_ip',20,900),('check_in_ip',3000,60),('check_in_identity',10,900),
      ('passport_ip',3000,60),('draw_connect',30,60),('draw_send',120,60),('logout_ip',30,900)
    ) limits(name,n,s) WHERE limits.name=policy_name;
    IF cap IS NULL THEN RAISE EXCEPTION 'Invalid policy' USING ERRCODE='22023'; END IF;
    INSERT INTO security_private.rate_windows AS w(bucket,subject_hash,started_at,requests)
      VALUES(policy_name,subject,at_time,1)
    ON CONFLICT(bucket,subject_hash) DO UPDATE SET
      requests=CASE WHEN w.started_at+make_interval(secs=>seconds)<=at_time THEN 1 ELSE least(w.requests+1,cap+1) END,
      started_at=CASE WHEN w.started_at+make_interval(secs=>seconds)<=at_time THEN at_time ELSE w.started_at END
    RETURNING requests,started_at INTO count_now,start_at;
    IF random()<0.01 THEN
      DELETE FROM security_private.rate_windows WHERE started_at<at_time-interval '1 day';
      DELETE FROM security_private.login_accounts WHERE window_started<at_time-interval '1 day'
        AND coalesce(locked_until,at_time)<=at_time AND coalesce(attempt_until,at_time)<=at_time;
    END IF;
    RETURN jsonb_build_object('allowed',count_now<=cap,'limit',cap,'remaining',greatest(0,cap-count_now),
      'retryAfter',greatest(1,ceil(extract(epoch FROM start_at+make_interval(secs=>seconds)-at_time))::integer));
  ELSIF action='login_begin' THEN
    INSERT INTO security_private.login_accounts(email_hash,window_started) VALUES(subject,at_time) ON CONFLICT DO NOTHING;
    SELECT * INTO account FROM security_private.login_accounts WHERE email_hash=subject FOR UPDATE;
    IF account.locked_until>at_time THEN
      RETURN jsonb_build_object('allowed',false,'reason','locked','retryAfter',greatest(1,ceil(extract(epoch FROM account.locked_until-at_time))::integer));
    END IF;
    IF account.attempt_until>at_time THEN
      RETURN jsonb_build_object('allowed',false,'reason','busy','retryAfter',1);
    END IF;
    next_attempt:=gen_random_uuid();
    UPDATE security_private.login_accounts SET
      failures=CASE WHEN window_started+interval '15 minutes'<=at_time OR locked_until IS NOT NULL THEN 0 ELSE failures END,
      window_started=CASE WHEN window_started+interval '15 minutes'<=at_time OR locked_until IS NOT NULL THEN at_time ELSE window_started END,
      locked_until=NULL,attempt_id=next_attempt,attempt_until=at_time+interval '25 seconds'
      WHERE email_hash=subject;
    RETURN jsonb_build_object('allowed',true,'attempt',next_attempt);
  ELSIF action='login_finish' THEN
    IF outcome NOT IN ('success','failure','ignored') OR outcome IS NULL THEN RAISE EXCEPTION 'Invalid outcome' USING ERRCODE='22023'; END IF;
    SELECT * INTO account FROM security_private.login_accounts WHERE email_hash=subject FOR UPDATE;
    IF NOT FOUND OR attempt IS NULL OR account.attempt_id IS DISTINCT FROM attempt OR account.attempt_until<at_time THEN
      RETURN jsonb_build_object('allowed',false,'reason','stale');
    END IF;
    count_now:=CASE WHEN outcome='success' THEN 0 WHEN outcome='failure' THEN account.failures+1 ELSE account.failures END;
    UPDATE security_private.login_accounts SET failures=least(count_now,10),
      locked_until=CASE WHEN count_now>=10 THEN at_time+interval '15 minutes' ELSE NULL END,
      window_started=CASE WHEN outcome='success' THEN at_time ELSE window_started END,
      attempt_id=NULL,attempt_until=NULL WHERE email_hash=subject;
    RETURN jsonb_build_object('allowed',true,'locked',count_now>=10,'retryAfter',CASE WHEN count_now>=10 THEN 900 ELSE 0 END);
  END IF;
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
-- Counter replacement (16 Dis 2026): a guest attends in place of a preregistered
-- officer. The original registration and any attendance it has are removed, the
-- replacement is preregistered on the same table, and then confirms attendance
-- (self check-in or the counter). Every row change is recorded by the existing
-- audit triggers under the acting admin.
BEGIN;
-- Name of the officer this registration replaced; NULL for ordinary registrations.
ALTER TABLE public.pendaftaran_peserta ADD COLUMN IF NOT EXISTS menggantikan_nama text;
ALTER TABLE public.pendaftaran_peserta DROP CONSTRAINT IF EXISTS preregistration_replaced_name;
ALTER TABLE public.pendaftaran_peserta ADD CONSTRAINT preregistration_replaced_name
  CHECK (menggantikan_nama IS NULL OR char_length(menggantikan_nama) BETWEEN 1 AND 200);

CREATE OR REPLACE FUNCTION public.replace_preregistered_participant(
  registration_id uuid, officer_name text, identity_number text, division text DEFAULT NULL,
  email_address text DEFAULT NULL, job_title text DEFAULT NULL, mobile_number text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE original public.pendaftaran_peserta; replacement public.pendaftaran_peserta;
  normalized_ic text; normalized_email text; job text; phone text; unit text; cancelled integer;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  SELECT r.* INTO original FROM public.pendaftaran_peserta r WHERE r.id=registration_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Peserta asal tidak ditemui.' USING ERRCODE='P0002'; END IF;
  -- Same lock order as check-in: event first, then the registration.
  PERFORM 1 FROM public.perhimpunan WHERE id=original.perhimpunan_id FOR UPDATE;
  SELECT r.* INTO original FROM public.pendaftaran_peserta r WHERE r.id=registration_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Peserta asal tidak ditemui.' USING ERRCODE='P0002'; END IF;

  normalized_ic := public.normalize_identity_number(identity_number);
  normalized_email := nullif(lower(btrim(email_address)),'');
  job := nullif(btrim(job_title),'');
  phone := nullif(btrim(mobile_number),'');
  unit := coalesce(nullif(btrim(division),''),original.bahagian_unit);
  IF officer_name IS NULL OR char_length(btrim(officer_name)) NOT BETWEEN 1 AND 200
    OR char_length(unit)>200
    OR (job IS NOT NULL AND char_length(job)>200)
    OR (phone IS NOT NULL AND (char_length(phone)>30
      OR phone !~ '^\+?[0-9][0-9[:space:]()-]*$' OR char_length(regexp_replace(phone,'[^0-9]','','g'))<7))
    OR (normalized_email IS NOT NULL AND (char_length(normalized_email)>254 OR normalized_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$')) THEN
    RAISE EXCEPTION 'Maklumat peserta pengganti tidak sah.' USING ERRCODE='22023';
  END IF;
  IF normalized_ic=original.no_kp THEN
    RAISE EXCEPTION 'Nombor KP pengganti sama dengan peserta asal.' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.cabutan_pemenang w JOIN public.kehadiran_peserta k ON k.id=w.peserta_id
      WHERE k.pendaftaran_id=registration_id) THEN
    RAISE EXCEPTION 'Peserta asal telah memenangi cabutan bertuah dan tidak boleh diganti.' USING ERRCODE='22023';
  END IF;

  -- Cancel the original attendance (ticket and QR stop working), then the registration.
  DELETE FROM public.kehadiran_peserta WHERE pendaftaran_id=registration_id;
  GET DIAGNOSTICS cancelled = ROW_COUNT;
  DELETE FROM public.pendaftaran_peserta WHERE id=registration_id;
  INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit,emel,jawatan,
    no_telefon_bimbit,no_meja,didaftar_oleh,menggantikan_nama)
  VALUES (original.perhimpunan_id,upper(btrim(officer_name)),normalized_ic,unit,normalized_email,job,
    phone,original.no_meja,auth.uid(),left(original.nama_pegawai,200))
  RETURNING * INTO replacement;
  RETURN jsonb_build_object('id',replacement.id,'nama_pegawai',replacement.nama_pegawai,
    'no_meja',replacement.no_meja,'menggantikan_nama',replacement.menggantikan_nama,
    'kehadiran_dibatalkan',cancelled>0);
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Nombor KP pengganti telah dipradaftar untuk sesi ini.' USING ERRCODE='23505';
END $$;
REVOKE ALL ON FUNCTION public.replace_preregistered_participant(uuid,text,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.replace_preregistered_participant(uuid,text,text,text,text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;

-- Counter delete (18 Dis 2026): the secretariat removes a preregistered guest at the
-- counter. Any attendance (ticket and QR) is removed with it. A lucky-draw winner
-- cannot be removed. Both row deletions are recorded by the existing audit triggers
-- under the acting admin. Edits to a guest's name, agency or email now also reach
-- the ticket of a guest who has already checked in (the table already did).
BEGIN;
CREATE OR REPLACE FUNCTION public.sync_attendance_details()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.kehadiran_peserta SET nama_pegawai=NEW.nama_pegawai,
    bahagian_unit=coalesce(NEW.bahagian_unit,''),emel=NEW.emel
  WHERE pendaftaran_id=NEW.id AND (nama_pegawai,bahagian_unit,emel)
    IS DISTINCT FROM (NEW.nama_pegawai,coalesce(NEW.bahagian_unit,''),NEW.emel);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.sync_attendance_details() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS sync_attendance_details ON public.pendaftaran_peserta;
CREATE TRIGGER sync_attendance_details AFTER UPDATE OF nama_pegawai,bahagian_unit,emel ON public.pendaftaran_peserta
  FOR EACH ROW EXECUTE FUNCTION public.sync_attendance_details();

CREATE OR REPLACE FUNCTION public.delete_preregistered_participant(registration_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE registration public.pendaftaran_peserta; cancelled integer;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE='42501'; END IF;
  SELECT r.* INTO registration FROM public.pendaftaran_peserta r WHERE r.id=registration_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Peserta tidak ditemui. Mungkin telah dipadam.' USING ERRCODE='P0002'; END IF;
  -- Same lock order as check-in: event first, then the registration.
  PERFORM 1 FROM public.perhimpunan WHERE id=registration.perhimpunan_id FOR UPDATE;
  SELECT r.* INTO registration FROM public.pendaftaran_peserta r WHERE r.id=registration_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Peserta tidak ditemui. Mungkin telah dipadam.' USING ERRCODE='P0002'; END IF;
  IF EXISTS (SELECT 1 FROM public.cabutan_pemenang w JOIN public.kehadiran_peserta k ON k.id=w.peserta_id
      WHERE k.pendaftaran_id=registration_id) THEN
    RAISE EXCEPTION 'Peserta ini telah memenangi cabutan bertuah dan tidak boleh dipadam.' USING ERRCODE='22023';
  END IF;
  DELETE FROM public.kehadiran_peserta WHERE pendaftaran_id=registration_id;
  GET DIAGNOSTICS cancelled = ROW_COUNT;
  DELETE FROM public.pendaftaran_peserta WHERE id=registration_id;
  RETURN jsonb_build_object('nama_pegawai',registration.nama_pegawai,'kehadiran_dibatalkan',cancelled>0);
END $$;
REVOKE ALL ON FUNCTION public.delete_preregistered_participant(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.delete_preregistered_participant(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
