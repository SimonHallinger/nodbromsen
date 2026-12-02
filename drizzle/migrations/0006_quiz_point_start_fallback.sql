CREATE OR REPLACE FUNCTION public.nb_point_start(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions; prev public.questions;
BEGIN
  IF r.phase <> 'arrival' THEN RETURN; END IF;
  SELECT * INTO q FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  IF NOT r.point_enabled OR q.lat IS NULL THEN PERFORM public.show_scores(p_secret); RETURN; END IF;
  IF r.trip_index > 0 THEN SELECT * INTO prev FROM public.questions WHERE id = r.trip_order[r.trip_index]; END IF;
  UPDATE public.rooms SET phase = 'point', point_ends_at = now() + interval '20 seconds',
    point_from_name = CASE WHEN prev.lat IS NULL THEN r.origin_name ELSE prev.destination END,
    point_from_lat = coalesce(prev.lat, r.origin_lat), point_from_lng = coalesce(prev.lng, r.origin_lng),
    point_to_name = q.destination, point_to_lat = q.lat, point_to_lng = q.lng
  WHERE id = r.id;
END $$;