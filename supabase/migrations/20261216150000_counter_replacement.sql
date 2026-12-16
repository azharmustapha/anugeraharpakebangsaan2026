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
