CREATE OR REPLACE FUNCTION public.nb_city_coords(p_name text, OUT lat double precision, OUT lng double precision)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT x.lat, x.lng FROM (
    SELECT pc.lat, pc.lng, 0 o FROM public.point_cities pc WHERE public.nb_norm(pc.name) = public.nb_norm(p_name)
    UNION ALL
    SELECT qq.lat, qq.lng, 1 FROM public.questions qq WHERE qq.setup_room_id IS NULL AND qq.lat IS NOT NULL AND public.nb_norm(qq.destination) = public.nb_norm(p_name)
  ) x ORDER BY x.o LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.nb_city_coords(text) FROM PUBLIC, anon, authenticated;

UPDATE public.questions SET lat = (public.nb_city_coords(destination)).lat, lng = (public.nb_city_coords(destination)).lng
WHERE setup_room_id IS NOT NULL AND lat IS NULL AND (public.nb_city_coords(destination)).lat IS NOT NULL;

UPDATE public.rooms SET origin_lat = (public.nb_city_coords(origin_name)).lat, origin_lng = (public.nb_city_coords(origin_name)).lng, origin_known = true
WHERE NOT origin_known AND (public.nb_city_coords(origin_name)).lat IS NOT NULL;

DO $$
DECLARE d text; o oid;
BEGIN
  SELECT p.oid INTO o FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='nb_save_setup_rounds';
  d := replace(pg_get_functiondef(o), 'coalesce(c.lat,la),coalesce(c.lng,lo))', 'coalesce(c.lat,la,(public.nb_city_coords(city)).lat),coalesce(c.lng,lo,(public.nb_city_coords(city)).lng))');
  IF d NOT LIKE '%nb_city_coords%' THEN RAISE EXCEPTION 'patch1 failed'; END IF;
  EXECUTE d;
  SELECT p.oid INTO o FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='nb_set_origin';
  d := replace(pg_get_functiondef(o), 'origin_lat = coalesce(c.lat, origin_lat), origin_lng = coalesce(c.lng, origin_lng),
    origin_known = c.id IS NOT NULL', 'origin_lat = coalesce((public.nb_city_coords(nm)).lat, origin_lat), origin_lng = coalesce((public.nb_city_coords(nm)).lng, origin_lng),
    origin_known = (public.nb_city_coords(nm)).lat IS NOT NULL');
  IF d NOT LIKE '%nb_city_coords%' THEN RAISE EXCEPTION 'patch2 failed'; END IF;
  EXECUTE d;
END $$;