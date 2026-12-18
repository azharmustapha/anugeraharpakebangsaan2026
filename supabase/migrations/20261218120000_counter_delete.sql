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
