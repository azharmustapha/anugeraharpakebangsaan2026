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
