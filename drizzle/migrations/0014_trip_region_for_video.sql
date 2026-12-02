CREATE OR REPLACE FUNCTION public.nb_region(p_lat double precision, p_lng double precision)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN p_lat IS NULL OR p_lng IS NULL THEN 'nordic'
    WHEN p_lng < -150 AND p_lat < 0 THEN 'oceania'
    WHEN p_lng < -30 THEN CASE WHEN p_lat >= 15 THEN 'northamerica' ELSE 'southamerica' END
    WHEN p_lat < -10 AND p_lng >= 110 THEN 'oceania'
    WHEN p_lng >= 60 THEN 'asia'
    WHEN p_lat < 35 OR (p_lng >= 35 AND p_lat < 42) THEN 'africa'
    WHEN p_lng >= 45 AND p_lat < 50 THEN 'asia'
    WHEN p_lat >= 55 AND p_lng < 32 THEN 'nordic'
    WHEN p_lat < 44.5 THEN 'south'
    WHEN p_lng >= 17 THEN 'east'
    ELSE 'central'
  END
$$;

CREATE OR REPLACE FUNCTION public.nb_trip_region(p_code text, p_secret uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.rooms; q public.questions;
BEGIN
  IF NOT public.check_host(p_code, p_secret) THEN RAISE EXCEPTION 'not host'; END IF;
  SELECT * INTO r FROM public.rooms WHERE code = upper(p_code);
  IF r.id IS NULL OR r.phase = 'lobby' OR r.trip_order IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO q FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  IF q.id IS NULL THEN RETURN NULL; END IF;
  RETURN public.nb_region(q.lat, q.lng);
END $$;

REVOKE ALL ON FUNCTION public.nb_trip_region(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.nb_trip_region(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nb_region(double precision, double precision) TO anon, authenticated;