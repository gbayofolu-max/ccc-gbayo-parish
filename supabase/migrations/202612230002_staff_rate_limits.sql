CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.staff_rate_limits (
  user_id uuid NOT NULL,
  endpoint text NOT NULL,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, endpoint)
);

REVOKE ALL ON TABLE private.staff_rate_limits
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_staff_rate_limit(
  p_user_id uuid,
  p_endpoint text
)
RETURNS TABLE (
  allowed boolean,
  retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_limit integer;
  v_window_start timestamptz;
  v_count integer;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required';
  END IF;

  v_limit := CASE p_endpoint
    WHEN 'voice_define' THEN 10
    WHEN 'voice_intent' THEN 20
    WHEN 'voice_quote' THEN 15
    WHEN 'search_verses' THEN 20
    ELSE NULL
  END;

  IF v_limit IS NULL THEN
    RAISE EXCEPTION 'Unknown rate-limit endpoint';
  END IF;

  v_window_start := to_timestamp(
    floor(extract(epoch FROM clock_timestamp()) / 60) * 60
  );

  INSERT INTO private.staff_rate_limits AS current_limit (
    user_id,
    endpoint,
    window_start,
    request_count
  )
  VALUES (
    p_user_id,
    p_endpoint,
    v_window_start,
    1
  )
  ON CONFLICT (user_id, endpoint)
  DO UPDATE SET
    window_start = CASE
      WHEN current_limit.window_start < EXCLUDED.window_start
        THEN EXCLUDED.window_start
      ELSE current_limit.window_start
    END,
    request_count = CASE
      WHEN current_limit.window_start < EXCLUDED.window_start
        THEN 1
      ELSE current_limit.request_count + 1
    END
  RETURNING request_count INTO v_count;

  RETURN QUERY SELECT
    v_count <= v_limit,
    CASE
      WHEN v_count <= v_limit THEN 0
      ELSE GREATEST(
        1,
        60 - floor(
          extract(epoch FROM clock_timestamp() - v_window_start)
        )::integer
      )
    END;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_staff_rate_limit(uuid, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.consume_staff_rate_limit(uuid, text)
  TO service_role;
