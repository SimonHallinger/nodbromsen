ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS origin_known boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.nb_set_origin(p_secret uuid, p_name text, p_enabled boolean) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); c public.point_cities; nm text := left(btrim(coalesce(p_name,'')),60);
BEGIN
  IF r.phase <> 'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
  IF length(nm) < 2 THEN RAISE EXCEPTION 'Ange var ni är'; END IF;
  SELECT * INTO c FROM public.point_cities WHERE public.nb_norm(name) = public.nb_norm(nm) LIMIT 1;
  UPDATE public.rooms SET origin_name = coalesce(c.name, nm), origin_lat = coalesce(c.lat, origin_lat), origin_lng = coalesce(c.lng, origin_lng),
    origin_known = c.id IS NOT NULL, point_enabled = coalesce(p_enabled, true) WHERE id = r.id;
  RETURN json_build_object('name', coalesce(c.name, nm));
END $$;
CREATE OR REPLACE FUNCTION public.nb_point_start(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions; prev public.questions;
BEGIN
  IF r.phase <> 'arrival' THEN RETURN; END IF;
  SELECT * INTO q FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  IF NOT r.point_enabled OR q.lat IS NULL THEN PERFORM public.show_scores(p_secret); RETURN; END IF;
  IF r.trip_index > 0 THEN SELECT * INTO prev FROM public.questions WHERE id = r.trip_order[r.trip_index]; END IF;
  IF prev.lat IS NULL AND (NOT r.origin_known OR r.origin_lat IS NULL) THEN PERFORM public.show_scores(p_secret); RETURN; END IF;
  UPDATE public.rooms SET phase = 'point', point_ends_at = now() + interval '20 seconds',
    point_from_name = CASE WHEN prev.lat IS NULL THEN r.origin_name ELSE prev.destination END,
    point_from_lat = coalesce(prev.lat, r.origin_lat), point_from_lng = coalesce(prev.lng, r.origin_lng),
    point_to_name = q.destination, point_to_lat = q.lat, point_to_lng = q.lng
  WHERE id = r.id;
END $$;