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
  participant public.kehadiran_peserta; winner public.cabutan_pemenang; result jsonb; main_draw boolean;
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
  -- Programme order: 80 in Slot 1, 75 in Slot 2, then main prizes.
  SELECT count(*) >= 155 INTO main_draw FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id;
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
  result := jsonb_build_object('winner',to_jsonb(winner),'candidates',candidates);
  INSERT INTO public.cabutan_permohonan(id,perhimpunan_id,keputusan) VALUES (draw_id,event_id,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.draw_cabutan_winner(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.draw_cabutan_winner(uuid,uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
