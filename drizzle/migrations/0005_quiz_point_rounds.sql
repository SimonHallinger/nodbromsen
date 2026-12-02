ALTER TABLE public.questions ADD COLUMN lat double precision, ADD COLUMN lng double precision;
UPDATE public.questions q SET lat = c.lat, lng = c.lng FROM public.point_cities c WHERE public.nb_norm(c.name) = public.nb_norm(q.destination);
UPDATE public.questions SET lat = 59.8586, lng = 17.6389 WHERE destination = 'Uppsala' AND lat IS NULL;
UPDATE public.questions SET lat = 57.6348, lng = 18.2948 WHERE destination = 'Visby' AND lat IS NULL;
UPDATE public.questions SET lat = 57.7089, lng = 11.9746 WHERE destination = 'Göteborg' AND lat IS NULL;

ALTER TABLE public.rooms
  ADD COLUMN origin_name text NOT NULL DEFAULT 'Göteborg',
  ADD COLUMN origin_lat double precision NOT NULL DEFAULT 57.7089,
  ADD COLUMN origin_lng double precision NOT NULL DEFAULT 11.9746,
  ADD COLUMN point_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN point_ends_at timestamptz,
  ADD COLUMN point_from_name text, ADD COLUMN point_from_lat double precision, ADD COLUMN point_from_lng double precision,
  ADD COLUMN point_to_name text, ADD COLUMN point_to_lat double precision, ADD COLUMN point_to_lng double precision;
ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_phase_check;
ALTER TABLE public.rooms ADD CONSTRAINT rooms_phase_check CHECK (phase = ANY (ARRAY['lobby','travel','arrival','point','point_reveal','scores','final']));

CREATE TABLE public.quiz_point_guesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  trip_index int NOT NULL,
  heading double precision, error_deg double precision, points int,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, trip_index)
);
CREATE INDEX quiz_point_guesses_room_idx ON public.quiz_point_guesses(room_id);
GRANT SELECT ON public.quiz_point_guesses TO anon, authenticated;
GRANT ALL ON public.quiz_point_guesses TO service_role;
ALTER TABLE public.quiz_point_guesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read quiz point guesses" ON public.quiz_point_guesses FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.quiz_point_raw (guess_id uuid PRIMARY KEY REFERENCES public.quiz_point_guesses(id) ON DELETE CASCADE, heading double precision NOT NULL);
GRANT ALL ON public.quiz_point_raw TO service_role;
ALTER TABLE public.quiz_point_raw ENABLE ROW LEVEL SECURITY;

ALTER PUBLICATION supabase_realtime ADD TABLE public.quiz_point_guesses;

CREATE OR REPLACE FUNCTION public.nb_set_origin(p_secret uuid, p_name text, p_enabled boolean) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); c public.point_cities;
BEGIN
  IF r.phase <> 'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
  SELECT * INTO c FROM public.point_cities WHERE public.nb_norm(name) = public.nb_norm(p_name) LIMIT 1;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Välj en stad i listan'; END IF;
  UPDATE public.rooms SET origin_name = c.name, origin_lat = c.lat, origin_lng = c.lng, point_enabled = coalesce(p_enabled, true) WHERE id = r.id;
  RETURN json_build_object('name', c.name);
END $$;

CREATE OR REPLACE FUNCTION public.nb_origin_cities() RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT name FROM public.point_cities ORDER BY name $$;

CREATE OR REPLACE FUNCTION public.nb_point_start(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions; prev public.questions;
BEGIN
  IF r.phase <> 'arrival' OR NOT r.point_enabled THEN RETURN; END IF;
  SELECT * INTO q FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  IF q.lat IS NULL THEN RETURN; END IF;
  IF r.trip_index > 0 THEN SELECT * INTO prev FROM public.questions WHERE id = r.trip_order[r.trip_index]; END IF;
  UPDATE public.rooms SET phase = 'point', point_ends_at = now() + interval '20 seconds',
    point_from_name = CASE WHEN prev.lat IS NULL THEN r.origin_name ELSE prev.destination END,
    point_from_lat = coalesce(prev.lat, r.origin_lat), point_from_lng = coalesce(prev.lng, r.origin_lng),
    point_to_name = q.destination, point_to_lat = q.lat, point_to_lng = q.lng
  WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.nb_point_guess(p_token uuid, p_heading double precision) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.teams; r public.rooms; gid uuid;
BEGIN
  SELECT tm.* INTO t FROM public.teams tm JOIN public.team_tokens k ON k.team_id = tm.id WHERE k.token = p_token;
  IF t.id IS NULL THEN RAISE EXCEPTION 'Okänt lag'; END IF;
  SELECT * INTO r FROM public.rooms WHERE id = t.room_id FOR UPDATE;
  IF r.phase <> 'point' THEN RAISE EXCEPTION 'Pekrundan är slut'; END IF;
  IF p_heading IS NULL OR p_heading <> p_heading THEN RAISE EXCEPTION 'Ogiltig riktning'; END IF;
  IF EXISTS (SELECT 1 FROM public.quiz_point_guesses WHERE team_id = t.id AND trip_index = r.trip_index) THEN RAISE EXCEPTION 'Redan låst'; END IF;
  INSERT INTO public.quiz_point_guesses(room_id, team_id, trip_index) VALUES (r.id, t.id, r.trip_index) RETURNING id INTO gid;
  INSERT INTO public.quiz_point_raw(guess_id, heading) VALUES (gid, ((p_heading::numeric % 360) + 360) % 360);
END $$;

CREATE OR REPLACE FUNCTION public.nb_point_reveal(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); truth float8;
BEGIN
  IF r.phase <> 'point' THEN RETURN; END IF;
  truth := public.pt_bearing(r.point_from_lat, r.point_from_lng, r.point_to_lat, r.point_to_lng);
  UPDATE public.quiz_point_guesses g SET heading = x.heading, error_deg = public.pt_angle_diff(x.heading, truth),
    points = round(public.pt_points(public.pt_angle_diff(x.heading, truth)) / 10.0)
  FROM public.quiz_point_raw x WHERE x.guess_id = g.id AND g.room_id = r.id AND g.trip_index = r.trip_index;
  UPDATE public.rooms SET phase = 'point_reveal', point_ends_at = NULL WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.show_scores(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  IF r.phase NOT IN ('arrival', 'point_reveal') THEN RETURN; END IF;
  UPDATE public.rooms SET phase = CASE WHEN r.trip_index + 1 >= coalesce(array_length(r.trip_order,1),0) THEN 'final' ELSE 'scores' END WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.new_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  DELETE FROM public.brakes WHERE room_id = r.id;
  DELETE FROM public.quiz_point_guesses WHERE room_id = r.id;
  UPDATE public.rooms SET phase = 'lobby', trip_order = '{}', trip_index = 0, clue_index = 0, clue_ends_at = NULL, paused_remaining_ms = NULL, point_ends_at = NULL WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.start_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); ord int[]; custom_id int;
BEGIN
 IF r.phase<>'lobby' OR NOT r.joins_open THEN RAISE EXCEPTION 'Öppna väntrummet först'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.teams WHERE room_id=r.id) THEN RAISE EXCEPTION 'Inga lag har gått med'; END IF;
 SELECT id INTO custom_id FROM public.questions WHERE setup_room_id=r.id;
 SELECT array_agg(id) INTO ord FROM (SELECT id FROM public.questions WHERE setup_room_id IS NULL AND (custom_id IS NULL OR public.nb_norm(destination)<>(SELECT public.nb_norm(destination) FROM public.questions WHERE id=custom_id)) ORDER BY random() LIMIT greatest(0,r.trip_count-CASE WHEN custom_id IS NULL THEN 0 ELSE 1 END)) q;
 IF custom_id IS NOT NULL THEN ord:=ARRAY[custom_id]||coalesce(ord,'{}'::int[]); END IF;
 IF coalesce(array_length(ord,1),0)=0 THEN RAISE EXCEPTION 'Inga frågor finns'; END IF;
 DELETE FROM public.brakes WHERE room_id=r.id;
 DELETE FROM public.quiz_point_guesses WHERE room_id=r.id;
 UPDATE public.rooms SET phase='travel',trip_order=ord,trip_index=0,clue_index=0,paused_remaining_ms=NULL,clue_ends_at=now()+make_interval(secs=>r.clue_seconds) WHERE id=r.id;
END $$;

-- custom city: coordinates from known cities when the name matches
CREATE OR REPLACE FUNCTION public.nb_save_setup(p_secret uuid, p_city text, p_clues text[], p_rounds integer, p_seconds integer, p_open boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); c public.point_cities;
BEGIN
 IF r.phase<>'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
 IF p_rounds NOT IN(1,3,5,8,12) OR p_seconds NOT IN(20,30,45,60) THEN RAISE EXCEPTION 'Ogiltiga inställningar'; END IF;
 IF length(btrim(coalesce(p_city,''))) NOT BETWEEN 2 AND 100 OR coalesce(array_length(p_clues,1),0)<>5 OR EXISTS(SELECT 1 FROM unnest(p_clues) x WHERE x IS NULL OR length(btrim(x)) NOT BETWEEN 1 AND 600) THEN RAISE EXCEPTION 'Ange en stad och fem ledtrådar'; END IF;
 SELECT * INTO c FROM public.point_cities WHERE public.nb_norm(name) = public.nb_norm(p_city) LIMIT 1;
 INSERT INTO public.questions(destination,accept,clues,setup_room_id,lat,lng) VALUES(btrim(p_city),'{}',p_clues,r.id,c.lat,c.lng)
   ON CONFLICT(setup_room_id) WHERE setup_room_id IS NOT NULL DO UPDATE SET destination=excluded.destination,clues=excluded.clues,lat=excluded.lat,lng=excluded.lng;
 UPDATE public.rooms SET trip_count=p_rounds,clue_seconds=p_seconds,joins_open=p_open WHERE id=r.id;
END $$;

CREATE OR REPLACE FUNCTION public.nb_get_setup(p_secret uuid) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions;
BEGIN
 SELECT * INTO q FROM public.questions WHERE setup_room_id=r.id;
 RETURN json_build_object('code',r.code,'joins_open',r.joins_open,'phase',r.phase,'rounds',r.trip_count,'seconds',r.clue_seconds,'city',coalesce(q.destination,''),'clues',coalesce(q.clues,ARRAY['','','','','']::text[]),'origin',r.origin_name,'point_enabled',r.point_enabled);
END $$;

GRANT EXECUTE ON FUNCTION public.nb_set_origin(uuid,text,boolean), public.nb_origin_cities(), public.nb_point_start(uuid), public.nb_point_guess(uuid,double precision), public.nb_point_reveal(uuid) TO anon, authenticated;