-- Preserve existing winners and idempotent retry snapshots.
BEGIN;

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

NOTIFY pgrst, 'reload schema';
COMMIT;
