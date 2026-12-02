CREATE OR REPLACE FUNCTION public.nb_set_origin(p_secret uuid, p_name text, p_enabled boolean) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); c public.point_cities; nm text := left(btrim(coalesce(p_name,'')),60);
BEGIN
  IF r.phase <> 'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
  IF length(nm) < 2 THEN RAISE EXCEPTION 'Ange var ni är'; END IF;
  SELECT * INTO c FROM public.point_cities WHERE public.nb_norm(name) = public.nb_norm(nm) LIMIT 1;
  UPDATE public.rooms SET origin_name = coalesce(c.name, nm), origin_lat = c.lat, origin_lng = c.lng, point_enabled = coalesce(p_enabled, true) WHERE id = r.id;
  RETURN json_build_object('name', coalesce(c.name, nm));
END $$;

CREATE OR REPLACE FUNCTION public.nb_point_start(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions; prev public.questions;
BEGIN
  IF r.phase <> 'arrival' THEN RETURN; END IF;
  SELECT * INTO q FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  IF NOT r.point_enabled OR q.lat IS NULL THEN PERFORM public.show_scores(p_secret); RETURN; END IF;
  IF r.trip_index > 0 THEN SELECT * INTO prev FROM public.questions WHERE id = r.trip_order[r.trip_index]; END IF;
  IF coalesce(prev.lat, r.origin_lat) IS NULL THEN PERFORM public.show_scores(p_secret); RETURN; END IF;
  UPDATE public.rooms SET phase = 'point', point_ends_at = now() + interval '20 seconds',
    point_from_name = CASE WHEN prev.lat IS NULL THEN r.origin_name ELSE prev.destination END,
    point_from_lat = coalesce(prev.lat, r.origin_lat), point_from_lng = coalesce(prev.lng, r.origin_lng),
    point_to_name = q.destination, point_to_lat = q.lat, point_to_lng = q.lng
  WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.nb_save_setup_rounds(p_secret uuid, p_rounds_data jsonb, p_rounds integer, p_seconds integer, p_open boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); c public.point_cities; item jsonb; i int := 0; cl text[]; city text; kept int[] := '{}'; la double precision; lo double precision;
BEGIN
 IF r.phase<>'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
 IF p_rounds NOT IN(1,3,5,8,12) OR p_seconds NOT IN(20,30,45,60) THEN RAISE EXCEPTION 'Ogiltiga inställningar'; END IF;
 IF jsonb_typeof(p_rounds_data)<>'array' OR jsonb_array_length(p_rounds_data)>p_rounds THEN RAISE EXCEPTION 'Ogiltiga rundor'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_rounds_data) LOOP
  city := btrim(coalesce(item->>'city',''));
  SELECT coalesce(array_agg(x),'{}') INTO cl FROM jsonb_array_elements_text(coalesce(item->'clues','[]'::jsonb)) x;
  IF city='' AND NOT EXISTS(SELECT 1 FROM unnest(cl) x WHERE btrim(x)<>'') THEN i:=i+1; CONTINUE; END IF;
  IF length(city) NOT BETWEEN 2 AND 100 OR coalesce(array_length(cl,1),0)<>5 OR EXISTS(SELECT 1 FROM unnest(cl) x WHERE length(btrim(x)) NOT BETWEEN 1 AND 600) THEN
   RAISE EXCEPTION 'Runda %: ange en stad och fem ledtrådar', i+1; END IF;
  c := NULL;
  SELECT * INTO c FROM public.point_cities WHERE public.nb_norm(name)=public.nb_norm(city) LIMIT 1;
  la := NULL; lo := NULL;
  IF jsonb_typeof(item->'lat')='number' AND jsonb_typeof(item->'lng')='number' THEN
   la := (item->>'lat')::double precision; lo := (item->>'lng')::double precision;
   IF la NOT BETWEEN -90 AND 90 OR lo NOT BETWEEN -180 AND 180 THEN la := NULL; lo := NULL; END IF;
  END IF;
  INSERT INTO public.questions(destination,accept,clues,setup_room_id,setup_index,lat,lng) VALUES(city,'{}',cl,r.id,i,coalesce(c.lat,la),coalesce(c.lng,lo))
   ON CONFLICT(setup_room_id,setup_index) WHERE setup_room_id IS NOT NULL DO UPDATE SET destination=excluded.destination,clues=excluded.clues,lat=excluded.lat,lng=excluded.lng;
  kept := kept||i; i:=i+1;
 END LOOP;
 IF p_open AND coalesce(array_length(kept,1),0)=0 THEN RAISE EXCEPTION 'Ange minst en stad'; END IF;
 DELETE FROM public.questions WHERE setup_room_id=r.id AND NOT (setup_index = ANY(kept));
 UPDATE public.rooms SET trip_count=p_rounds,clue_seconds=p_seconds,joins_open=p_open,point_enabled=true WHERE id=r.id;
END $$;