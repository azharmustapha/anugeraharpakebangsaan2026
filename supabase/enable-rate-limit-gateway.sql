-- Deployment step: run ONLY after every app instance has APP_SECURITY_SECRET and
-- the server-only database gateway deployed. Older clients will be denied.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM security_private.server_keys WHERE name='app') THEN
    RAISE EXCEPTION 'Provision the app capability before enabling the gateway';
  END IF;
END $$;
ALTER ROLE authenticator SET pgrst.db_pre_request='security_private.require_gateway';
NOTIFY pgrst,'reload config';
COMMIT;
