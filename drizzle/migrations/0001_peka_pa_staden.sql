CREATE TABLE public.point_cities (id serial PRIMARY KEY, name text NOT NULL, lat double precision NOT NULL, lng double precision NOT NULL);
GRANT ALL ON public.point_cities TO service_role;
ALTER TABLE public.point_cities ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.point_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  phase text NOT NULL DEFAULT 'lobby',
  round_index int NOT NULL DEFAULT 0,
  round_count int NOT NULL DEFAULT 5,
  round_seconds int NOT NULL DEFAULT 15,
  round_ends_at timestamptz,
  city_order int[] NOT NULL DEFAULT '{}',
  city_name text,
  city_lat double precision,
  city_lng double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.point_rooms TO anon, authenticated;
GRANT ALL ON public.point_rooms TO service_role;
ALTER TABLE public.point_rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read point rooms" ON public.point_rooms FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.point_room_secrets (room_id uuid PRIMARY KEY REFERENCES public.point_rooms(id) ON DELETE CASCADE, host_secret uuid NOT NULL DEFAULT gen_random_uuid());
GRANT ALL ON public.point_room_secrets TO service_role;
ALTER TABLE public.point_room_secrets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.point_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.point_rooms(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX point_teams_room_idx ON public.point_teams(room_id);
GRANT SELECT ON public.point_teams TO anon, authenticated;
GRANT ALL ON public.point_teams TO service_role;
ALTER TABLE public.point_teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read point teams" ON public.point_teams FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.point_team_tokens (team_id uuid PRIMARY KEY REFERENCES public.point_teams(id) ON DELETE CASCADE, token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid());
GRANT ALL ON public.point_team_tokens TO service_role;
ALTER TABLE public.point_team_tokens ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.point_guesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.point_rooms(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.point_teams(id) ON DELETE CASCADE,
  round_index int NOT NULL,
  heading double precision,
  error_deg double precision,
  points int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, round_index)
);
CREATE INDEX point_guesses_room_idx ON public.point_guesses(room_id);
GRANT SELECT ON public.point_guesses TO anon, authenticated;
GRANT ALL ON public.point_guesses TO service_role;
ALTER TABLE public.point_guesses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read point guesses" ON public.point_guesses FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.point_guess_raw (guess_id uuid PRIMARY KEY REFERENCES public.point_guesses(id) ON DELETE CASCADE, heading double precision NOT NULL);
GRANT ALL ON public.point_guess_raw TO service_role;
ALTER TABLE public.point_guess_raw ENABLE ROW LEVEL SECURITY;

ALTER PUBLICATION supabase_realtime ADD TABLE public.point_rooms, public.point_teams, public.point_guesses;

CREATE OR REPLACE FUNCTION public.pt_bearing(lat1 float8, lng1 float8, lat2 float8, lng2 float8) RETURNS float8 LANGUAGE sql IMMUTABLE AS $$
  SELECT (degrees(atan2(sin(radians(lng2-lng1))*cos(radians(lat2)),
    cos(radians(lat1))*sin(radians(lat2)) - sin(radians(lat1))*cos(radians(lat2))*cos(radians(lng2-lng1)))) + 360)::numeric % 360
$$;
CREATE OR REPLACE FUNCTION public.pt_angle_diff(a float8, b float8) RETURNS float8 LANGUAGE sql IMMUTABLE AS $$
  SELECT 180 - abs(abs((a - b)::numeric % 360) - 180)
$$;
CREATE OR REPLACE FUNCTION public.pt_points(err float8) RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT greatest(0, round(100 * (1 - err / 90)))::int
$$;

CREATE OR REPLACE FUNCTION public.pt_host_room(p_secret uuid) RETURNS public.point_rooms LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms;
BEGIN
  SELECT pr.* INTO r FROM public.point_rooms pr JOIN public.point_room_secrets s ON s.room_id = pr.id WHERE s.host_secret = p_secret FOR UPDATE OF pr;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Ogiltig värdnyckel'; END IF;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.pt_create_room() RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text; rid uuid; sec uuid; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ'; i int;
BEGIN
  LOOP
    c := '';
    FOR i IN 1..4 LOOP c := c || substr(letters, 1 + floor(random()*length(letters))::int, 1); END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.point_rooms WHERE code = c);
  END LOOP;
  INSERT INTO public.point_rooms(code) VALUES (c) RETURNING id INTO rid;
  INSERT INTO public.point_room_secrets(room_id) VALUES (rid) RETURNING host_secret INTO sec;
  RETURN json_build_object('code', c, 'host_secret', sec);
END $$;

CREATE OR REPLACE FUNCTION public.pt_check_host(p_code text, p_secret uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.point_rooms r JOIN public.point_room_secrets s ON s.room_id = r.id WHERE r.code = upper(p_code) AND s.host_secret = p_secret)
$$;

CREATE OR REPLACE FUNCTION public.pt_settings(p_secret uuid, p_rounds int, p_seconds int) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret);
BEGIN
  UPDATE public.point_rooms SET round_count = least(greatest(p_rounds,1),20), round_seconds = least(greatest(p_seconds,5),60) WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.pt_remove_team(p_secret uuid, p_team uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret);
BEGIN DELETE FROM public.point_teams WHERE id = p_team AND room_id = r.id; END $$;

CREATE OR REPLACE FUNCTION public.pt_begin_round(p_room uuid, p_idx int) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms; cname text;
BEGIN
  SELECT * INTO r FROM public.point_rooms WHERE id = p_room;
  SELECT name INTO cname FROM public.point_cities WHERE id = r.city_order[p_idx + 1];
  UPDATE public.point_rooms SET phase = 'round', round_index = p_idx, city_name = cname, city_lat = NULL, city_lng = NULL,
    round_ends_at = now() + make_interval(secs => r.round_seconds) WHERE id = p_room;
END $$;

CREATE OR REPLACE FUNCTION public.pt_start(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret); ord int[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.point_teams WHERE room_id = r.id) THEN RAISE EXCEPTION 'Minst ett lag behövs'; END IF;
  SELECT array_agg(id) INTO ord FROM (SELECT id FROM public.point_cities ORDER BY random() LIMIT r.round_count) q;
  DELETE FROM public.point_guesses WHERE room_id = r.id;
  UPDATE public.point_rooms SET city_order = ord, round_count = coalesce(array_length(ord,1),0) WHERE id = r.id;
  PERFORM public.pt_begin_round(r.id, 0);
END $$;

CREATE OR REPLACE FUNCTION public.pt_reveal(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret); c public.point_cities; truth float8;
BEGIN
  IF r.phase <> 'round' THEN RETURN; END IF;
  SELECT * INTO c FROM public.point_cities WHERE id = r.city_order[r.round_index + 1];
  truth := public.pt_bearing(57.7089, 11.9746, c.lat, c.lng);
  UPDATE public.point_guesses g SET heading = x.heading, error_deg = public.pt_angle_diff(x.heading, truth),
    points = public.pt_points(public.pt_angle_diff(x.heading, truth))
    FROM public.point_guess_raw x WHERE x.guess_id = g.id AND g.room_id = r.id AND g.round_index = r.round_index;
  UPDATE public.point_rooms SET phase = 'reveal', round_ends_at = NULL, city_lat = c.lat, city_lng = c.lng WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.pt_next(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret);
BEGIN
  IF r.phase <> 'reveal' THEN RETURN; END IF;
  IF r.round_index + 1 >= r.round_count THEN UPDATE public.point_rooms SET phase = 'final' WHERE id = r.id;
  ELSE PERFORM public.pt_begin_round(r.id, r.round_index + 1); END IF;
END $$;

CREATE OR REPLACE FUNCTION public.pt_new_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret);
BEGIN
  DELETE FROM public.point_guesses WHERE room_id = r.id;
  UPDATE public.point_rooms SET phase = 'lobby', round_index = 0, round_ends_at = NULL, city_order = '{}', city_name = NULL, city_lat = NULL, city_lng = NULL WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.pt_join(p_code text, p_name text) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms; nm text; base text; n int := 1; col text; tid uuid; tok uuid;
  palette text[] := ARRAY['#ff453a','#0a84ff','#30d158','#ffd60a','#bf5af2','#ff9f0a','#64d2ff','#ff375f','#5e5ce6','#ac8e68','#66d4cf','#e5e5ea'];
BEGIN
  SELECT * INTO r FROM public.point_rooms WHERE code = upper(p_code) FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Rummet finns inte'; END IF;
  base := left(btrim(coalesce(p_name,'')), 24);
  IF base = '' THEN RAISE EXCEPTION 'Ange ett namn'; END IF;
  IF (SELECT count(*) FROM public.point_teams WHERE room_id = r.id) >= 12 THEN RAISE EXCEPTION 'Spelet är fullt (max 12)'; END IF;
  nm := base;
  WHILE EXISTS (SELECT 1 FROM public.point_teams WHERE room_id = r.id AND lower(name) = lower(nm)) LOOP n := n + 1; nm := base || ' ' || n; END LOOP;
  SELECT c INTO col FROM unnest(palette) WITH ORDINALITY AS p(c, i) WHERE c NOT IN (SELECT color FROM public.point_teams WHERE room_id = r.id) ORDER BY i LIMIT 1;
  INSERT INTO public.point_teams(room_id, name, color) VALUES (r.id, nm, coalesce(col, palette[1])) RETURNING id INTO tid;
  INSERT INTO public.point_team_tokens(team_id) VALUES (tid) RETURNING token INTO tok;
  RETURN json_build_object('team_id', tid, 'token', tok);
END $$;

CREATE OR REPLACE FUNCTION public.pt_my_team(p_token uuid) RETURNS json LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object('team_id', t.id, 'code', r.code) FROM public.point_team_tokens k JOIN public.point_teams t ON t.id = k.team_id JOIN public.point_rooms r ON r.id = t.room_id WHERE k.token = p_token
$$;

CREATE OR REPLACE FUNCTION public.pt_guess(p_token uuid, p_heading float8) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.point_teams; r public.point_rooms; gid uuid;
BEGIN
  SELECT pt.* INTO t FROM public.point_teams pt JOIN public.point_team_tokens k ON k.team_id = pt.id WHERE k.token = p_token;
  IF t.id IS NULL THEN RAISE EXCEPTION 'Okänt lag'; END IF;
  SELECT * INTO r FROM public.point_rooms WHERE id = t.room_id FOR UPDATE;
  IF r.phase <> 'round' THEN RAISE EXCEPTION 'Rundan är slut'; END IF;
  IF p_heading IS NULL OR p_heading <> p_heading THEN RAISE EXCEPTION 'Ogiltig riktning'; END IF;
  IF EXISTS (SELECT 1 FROM public.point_guesses WHERE team_id = t.id AND round_index = r.round_index) THEN RAISE EXCEPTION 'Redan låst'; END IF;
  INSERT INTO public.point_guesses(room_id, team_id, round_index) VALUES (r.id, t.id, r.round_index) RETURNING id INTO gid;
  INSERT INTO public.point_guess_raw(guess_id, heading) VALUES (gid, ((p_heading::numeric % 360) + 360) % 360);
END $$;

REVOKE EXECUTE ON FUNCTION public.pt_host_room(uuid), public.pt_begin_round(uuid,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pt_create_room(), public.pt_check_host(text,uuid), public.pt_settings(uuid,int,int), public.pt_remove_team(uuid,uuid),
  public.pt_start(uuid), public.pt_reveal(uuid), public.pt_next(uuid), public.pt_new_game(uuid), public.pt_join(text,text), public.pt_my_team(uuid), public.pt_guess(uuid,float8)
  TO anon, authenticated;

INSERT INTO public.point_cities(name, lat, lng) VALUES
('New York', 40.7128, -74.0060), ('Tokyo', 35.6762, 139.6503), ('Kapstaden', -33.9249, 18.4241), ('Sydney', -33.8688, 151.2093),
('Rio de Janeiro', -22.9068, -43.1729), ('Kairo', 30.0444, 31.2357), ('Reykjavik', 64.1466, -21.9426), ('Kiruna', 67.8558, 20.2253),
('London', 51.5074, -0.1278), ('Paris', 48.8566, 2.3522), ('Rom', 41.9028, 12.4964), ('Madrid', 40.4168, -3.7038),
('Berlin', 52.5200, 13.4050), ('Moskva', 55.7558, 37.6173), ('Istanbul', 41.0082, 28.9784), ('Aten', 37.9838, 23.7275),
('Helsingfors', 60.1699, 24.9384), ('Oslo', 59.9139, 10.7522), ('Köpenhamn', 55.6761, 12.5683), ('Stockholm', 59.3293, 18.0686),
('Malmö', 55.6050, 13.0038), ('Dubai', 25.2048, 55.2708), ('Mumbai', 19.0760, 72.8777), ('Peking', 39.9042, 116.4074),
('Bangkok', 13.7563, 100.5018), ('Singapore', 1.3521, 103.8198), ('Los Angeles', 34.0522, -118.2437), ('Mexico City', 19.4326, -99.1332),
('Buenos Aires', -34.6037, -58.3816), ('Lima', -12.0464, -77.0428), ('Nairobi', -1.2921, 36.8219), ('Lagos', 6.5244, 3.3792),
('Marrakech', 31.6295, -7.9811), ('Toronto', 43.6532, -79.3832), ('Anchorage', 61.2181, -149.9003), ('Honolulu', 21.3069, -157.8583),
('Auckland', -36.8485, 174.7633), ('Nuuk', 64.1814, -51.6941), ('Jerusalem', 31.7683, 35.2137), ('Kathmandu', 27.7172, 85.3240),
('Seoul', 37.5665, 126.9780), ('Havanna', 23.1136, -82.3666);