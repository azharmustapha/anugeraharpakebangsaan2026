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
