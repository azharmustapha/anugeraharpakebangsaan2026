-- Keep every draw attempt; resolving an absent winner releases only its prize.
BEGIN;
ALTER TABLE public.cabutan_pemenang
  ADD COLUMN IF NOT EXISTS nombor_hadiah integer CHECK (nombor_hadiah BETWEEN 1 AND 164),
  ADD COLUMN IF NOT EXISTS status_pemenang text NOT NULL DEFAULT 'disahkan'
    CHECK (status_pemenang IN ('menunggu','disahkan','tidak_hadir'));

WITH ordered AS (
  SELECT id, row_number() OVER (PARTITION BY perhimpunan_id ORDER BY dicipta_pada,id) AS position
  FROM public.cabutan_pemenang
)
UPDATE public.cabutan_pemenang w SET nombor_hadiah=165-o.position
FROM ordered o WHERE o.id=w.id AND o.position<=164 AND w.nombor_hadiah IS NULL;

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
  IF draw_count>=164 THEN RAISE EXCEPTION 'Semua 164 hadiah telah dicabut.' USING ERRCODE='P0001'; END IF;
  IF draw_count<154 THEN
    IF requested_prize IS NOT NULL THEN RAISE EXCEPTION 'Lengkapkan Slot 1 dan Slot 2 dahulu.' USING ERRCODE='P0001'; END IF;
    prize := 164-draw_count;
  ELSE
    -- COALESCE preserves legacy fixture/import records without explicit prizes.
    WITH occupied AS (
      SELECT coalesce(w.nombor_hadiah,165-row_number() OVER (ORDER BY w.dicipta_pada,w.id)) AS number
      FROM public.cabutan_pemenang w WHERE w.perhimpunan_id=event_id AND w.status_pemenang<>'tidak_hadir'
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
  result := jsonb_build_object('winner',to_jsonb(winner),'candidates',candidates,'drawIndex',164-prize);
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
