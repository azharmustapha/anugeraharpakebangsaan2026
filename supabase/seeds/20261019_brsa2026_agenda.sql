-- LATEST agenda: WhatsApp Image 2026-10-13 at 22.22.25.jpeg.
-- Run this entire file in the configured project's Supabase SQL Editor.
-- Targets ONLY the verified BRSA2026 session on 19 October 2026.
-- Backs up the original schedule, preserves IDs of retained/renamed activities,
-- retires the two superseded activities, and can be rerun without duplicates.
-- Includes the optional-start migration. No end times are invented.
BEGIN;
LOCK TABLE public.atur_cara IN SHARE ROW EXCLUSIVE MODE;

DO $check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.perhimpunan
    WHERE id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
      AND kod_sesi = 'BRSA2026' AND tarikh = DATE '2026-10-19'
  ) THEN
    RAISE EXCEPTION 'Expected BRSA2026 session on 19 October 2026 was not found. No agenda was changed.';
  END IF;
END;
$check$;

ALTER TABLE public.atur_cara ALTER COLUMN masa_mula DROP NOT NULL;

CREATE TEMP TABLE poster_agenda (
  turutan integer PRIMARY KEY,
  masa_mula time,
  tajuk_agenda text UNIQUE NOT NULL,
  previous_title text
) ON COMMIT DROP;

INSERT INTO poster_agenda(turutan, masa_mula, tajuk_agenda, previous_title) VALUES
  (1, '08:00', 'Ketibaan dan Pendaftaran Warga JPA', NULL),
  (2, '08:10', 'Taklimat Keselamatan', NULL),
  (3, NULL, 'Tayangan Buletin JPA', NULL),
  (4, '08:15', 'Kuiz Kahoot', NULL),
  (5, '08:25', 'Slot Ceria Pagi!', 'Slot Ceria Pagi'),
  (6, '08:35', 'Persembahan Koir JPA', NULL),
  (7, '08:45', 'Ketibaan Pengarah-Pengarah Bahagian', NULL),
  (8, NULL, 'Ketibaan Tetamu-Tetamu Jemputan', 'Ketibaan Ketua Setiausaha dan Setiausaha Kerajaan Negeri'),
  (9, NULL, 'Ketibaan Timbalan-Timbalan Ketua Pengarah Perkhidmatan Awam', NULL),
  (10, '09:00', 'Ketibaan YBhg. Tan Sri Dr. Ketua Pengarah Perkhidmatan Awam', 'Ketibaan YBhg. Tan Sri Ketua Pengarah Perkhidmatan Awam'),
  (11, '09:05', 'Nyanyian Lagu Negaraku dan Lagu JPA Terbilang', NULL),
  (12, '09:15', 'Lafaz Ikrar Rukun Negara', 'Bacaan Ikrar'),
  (13, '09:20', 'Bacaan Doa', NULL),
  (14, '09:25', 'Tayangan Video Tema BRSA', 'Tayangan Montaj / Video BRSA'),
  (15, '09:30', 'Amanat YBhg. Tan Sri Dr. Ketua Pengarah Perkhidmatan Awam', 'Amanat YBhg. Tan Sri Dr. Wan Ahmad Dahlan bin Haji Abdul Aziz'),
  (16, NULL, 'Pelancaran Indeks Pengukuran H.E.M.A.T dan EPSA Pembudayaan H.E.M.A.T', 'Peluncuran Indeks H.E.M.A.T dan Modul EPSA H.E.M.A.T'),
  (17, NULL, 'Penyampaian Sijil Penghargaan: Pasukan Pembangunan Indeks Pengukuran H.E.M.A.T', 'Penyampaian Sijil Penghargaan kepada Pasukan Pembangunan Indeks H.E.M.A.T'),
  (18, NULL, 'Penyampaian Sijil Penghargaan: Dashboard H.E.M.A.T', 'Penyampaian Sijil Dashboard H.E.M.A.T'),
  (19, NULL, 'Penyampaian Sijil Penghargaan: Pensijilan Semula MS ISO 9001:2015 dan Pensijilan MS ISO 56001:2024', 'Penyampaian Pensijilan Semula MS ISO 9001:2015 dan Pensijilan MS ISO 56001:2024'),
  (20, NULL, 'Penyampaian Hadiah Juara Keseluruhan Dekad Bahasa Kebangsaan dan Dekad Membaca Kebangsaan (DBKDMK) Peringkat JPA Tahun 2026', NULL),
  (21, NULL, 'Penyampaian Hadiah Pemenang Pertandingan Cipta Logo ILTIZAM dan Indeks Prestasi Perkhidmatan Awam (I-PPA)', NULL),
  (22, '10:00', 'Persembahan BRSA', NULL),
  (23, '10:15', 'Sesi Bergambar & Majlis Bersurai', 'Sesi Bergambar');

DO $check$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.atur_cara a JOIN poster_agenda p
      ON a.tajuk_agenda = p.tajuk_agenda OR a.tajuk_agenda = p.previous_title
    WHERE a.perhimpunan_id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
    GROUP BY p.turutan HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate old/new agenda titles exist in BRSA2026. Review them before importing; no agenda rows were changed.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.atur_cara a
    WHERE a.perhimpunan_id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
      AND a.tajuk_agenda NOT IN ('Slot Kita dan Bahasa', 'Bersurai')
      AND NOT EXISTS (
        SELECT 1 FROM poster_agenda p
        WHERE a.tajuk_agenda = p.tajuk_agenda OR a.tajuk_agenda = p.previous_title
      )
  ) THEN
    RAISE EXCEPTION 'BRSA2026 has unrecognized activities. Review them before importing; no agenda rows were changed.';
  END IF;
END;
$check$;

-- Owner-only snapshot for recovery; reruns preserve the original backup.
CREATE TABLE IF NOT EXISTS public.atur_cara_import_backups (
  perhimpunan_id uuid PRIMARY KEY REFERENCES public.perhimpunan(id),
  agenda jsonb NOT NULL,
  disimpan_pada timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.atur_cara_import_backups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.atur_cara_import_backups FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS agenda_backups_api_deny ON public.atur_cara_import_backups;
CREATE POLICY agenda_backups_api_deny ON public.atur_cara_import_backups
  AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
INSERT INTO public.atur_cara_import_backups(perhimpunan_id, agenda)
SELECT '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid,
  coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.turutan, a.id), '[]'::jsonb)
FROM public.atur_cara a
WHERE a.perhimpunan_id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
ON CONFLICT (perhimpunan_id) DO NOTHING;

-- These old activities were removed/combined by the revised source.
DELETE FROM public.atur_cara
WHERE perhimpunan_id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
  AND tajuk_agenda IN ('Slot Kita dan Bahasa', 'Bersurai');

UPDATE public.atur_cara a
SET masa_mula = p.masa_mula, masa_tamat = NULL,
  turutan = p.turutan, tajuk_agenda = p.tajuk_agenda
FROM poster_agenda p
WHERE a.perhimpunan_id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
  AND (a.tajuk_agenda = p.tajuk_agenda OR a.tajuk_agenda = p.previous_title);

INSERT INTO public.atur_cara(perhimpunan_id, masa_mula, masa_tamat, tajuk_agenda, turutan)
SELECT '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid, p.masa_mula, NULL, p.tajuk_agenda, p.turutan
FROM poster_agenda p
WHERE NOT EXISTS (
  SELECT 1 FROM public.atur_cara a
  WHERE a.perhimpunan_id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
    AND a.tajuk_agenda = p.tajuk_agenda
);

COMMIT;

SELECT turutan, masa_mula, masa_tamat, tajuk_agenda
FROM public.atur_cara
WHERE perhimpunan_id = '0553d80c-dbea-408c-970d-1df8fd78fd88'::uuid
ORDER BY turutan;
