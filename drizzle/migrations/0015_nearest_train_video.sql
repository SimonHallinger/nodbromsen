CREATE OR REPLACE FUNCTION public.nb_nearest_video(p_lat double precision, p_lng double precision)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN p_lat IS NULL OR p_lng IS NULL THEN 'norway' ELSE (
    SELECT k FROM (VALUES
      ('norway', 60.6, 7.5), ('central', 50.9, 9.6), ('east', 44.8, 20.5),
      ('asia', 35.8, 137.7), ('northamerica', 41.9, -87.7),
      ('southamerica', -22.95, -43.2), ('oceania', -40.9, 175.0)
    ) v(k, la, lo)
    ORDER BY 2 * asin(sqrt(
      power(sin(radians(la - p_lat) / 2), 2) +
      cos(radians(p_lat)) * cos(radians(la)) * power(sin(radians(lo - p_lng) / 2), 2)
    )) LIMIT 1) END
$$;

CREATE OR REPLACE FUNCTION public.nb_trip_video(p_code text, p_secret uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.rooms; q public.questions;
BEGIN
  IF NOT public.check_host(p_code, p_secret) THEN RAISE EXCEPTION 'not host'; END IF;
  SELECT * INTO r FROM public.rooms WHERE code = upper(p_code);
  IF r.id IS NULL OR r.phase = 'lobby' OR r.trip_order IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO q FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  IF q.id IS NULL THEN RETURN NULL; END IF;
  RETURN public.nb_nearest_video(q.lat, q.lng);
END $$;

REVOKE ALL ON FUNCTION public.nb_trip_video(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.nb_trip_video(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nb_nearest_video(double precision, double precision) TO anon, authenticated;
COMMENT ON FUNCTION public.nb_trip_region(text, uuid) IS 'DEPRECATED: replaced by nb_trip_video';