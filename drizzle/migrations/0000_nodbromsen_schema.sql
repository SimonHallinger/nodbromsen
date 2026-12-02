CREATE EXTENSION IF NOT EXISTS fuzzystrmatch WITH SCHEMA extensions;

CREATE TABLE public.questions (
  id serial PRIMARY KEY,
  destination text NOT NULL,
  accept text[] NOT NULL DEFAULT '{}',
  clues text[] NOT NULL CHECK (array_length(clues,1) = 5)
);
GRANT ALL ON public.questions TO service_role;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  phase text NOT NULL DEFAULT 'lobby' CHECK (phase IN ('lobby','travel','arrival','scores','final')),
  trip_order int[] NOT NULL DEFAULT '{}',
  trip_index int NOT NULL DEFAULT 0,
  clue_index int NOT NULL DEFAULT 0,
  clue_ends_at timestamptz,
  paused_remaining_ms int,
  clue_seconds int NOT NULL DEFAULT 30,
  trip_count int NOT NULL DEFAULT 5,
  last_brake jsonb NOT NULL DEFAULT '{"seq":0}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.rooms TO anon, authenticated;
GRANT ALL ON public.rooms TO service_role;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read rooms" ON public.rooms FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.room_secrets (
  room_id uuid PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  host_secret uuid NOT NULL DEFAULT gen_random_uuid()
);
GRANT ALL ON public.room_secrets TO service_role;
ALTER TABLE public.room_secrets ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX teams_room_idx ON public.teams(room_id);
GRANT SELECT ON public.teams TO anon, authenticated;
GRANT ALL ON public.teams TO service_role;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read teams" ON public.teams FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.team_tokens (
  team_id uuid PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
GRANT ALL ON public.team_tokens TO service_role;
ALTER TABLE public.team_tokens ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.brakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  trip_index int NOT NULL,
  points int NOT NULL,
  clue_index int NOT NULL,
  answered boolean NOT NULL DEFAULT false,
  correct boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, trip_index)
);
CREATE INDEX brakes_room_idx ON public.brakes(room_id, trip_index);
GRANT SELECT ON public.brakes TO anon, authenticated;
GRANT ALL ON public.brakes TO service_role;
ALTER TABLE public.brakes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read brakes" ON public.brakes FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.brake_answers (
  brake_id uuid PRIMARY KEY REFERENCES public.brakes(id) ON DELETE CASCADE,
  answer text NOT NULL
);
GRANT ALL ON public.brake_answers TO service_role;
ALTER TABLE public.brake_answers ENABLE ROW LEVEL SECURITY;

ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms, public.teams, public.brakes;
ALTER TABLE public.rooms REPLICA IDENTITY FULL;
ALTER TABLE public.brakes REPLICA IDENTITY FULL;
ALTER TABLE public.teams REPLICA IDENTITY FULL;

-- helpers
CREATE OR REPLACE FUNCTION public.nb_norm(t text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT regexp_replace(translate(lower(coalesce(t,'')), 'åäàáâãæçèéêëìíîïñòóôõöøùúûüýÿ', 'aaaaaaaceeeeiiiinoooooouuuuyy'), '[^a-z0-9]', '', 'g')
$$;

CREATE OR REPLACE FUNCTION public.nb_is_correct(ans text, accepts text[]) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public, extensions AS $$
  SELECT coalesce(bool_or(
    extensions.levenshtein(public.nb_norm(ans), public.nb_norm(a)) <=
      CASE WHEN length(public.nb_norm(a)) <= 3 THEN 0 WHEN length(public.nb_norm(a)) <= 6 THEN 1 ELSE 2 END
  ), false)
  FROM unnest(accepts) a
  WHERE public.nb_norm(ans) <> ''
$$;

CREATE OR REPLACE FUNCTION public.nb_host_room(p_secret uuid) RETURNS public.rooms LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms;
BEGIN
  SELECT rm.* INTO r FROM public.rooms rm JOIN public.room_secrets s ON s.room_id = rm.id WHERE s.host_secret = p_secret FOR UPDATE OF rm;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Ogiltig värdnyckel'; END IF;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.nb_host_room(uuid) FROM PUBLIC, anon, authenticated;

-- host RPCs
CREATE OR REPLACE FUNCTION public.create_room() RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c text; rid uuid; sec uuid; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ'; i int;
BEGIN
  LOOP
    c := '';
    FOR i IN 1..4 LOOP c := c || substr(letters, 1 + floor(random()*length(letters))::int, 1); END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE code = c);
  END LOOP;
  INSERT INTO public.rooms(code) VALUES (c) RETURNING id INTO rid;
  INSERT INTO public.room_secrets(room_id) VALUES (rid) RETURNING host_secret INTO sec;
  RETURN json_build_object('code', c, 'host_secret', sec);
END $$;

CREATE OR REPLACE FUNCTION public.set_settings(p_secret uuid, p_trips int, p_seconds int) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  IF p_trips NOT IN (3,5,8,12) OR p_seconds NOT IN (20,30,45,60) THEN RAISE EXCEPTION 'Ogiltigt val'; END IF;
  UPDATE public.rooms SET trip_count = p_trips, clue_seconds = p_seconds WHERE id = r.id AND phase = 'lobby';
END $$;

CREATE OR REPLACE FUNCTION public.remove_team(p_secret uuid, p_team uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN DELETE FROM public.teams WHERE id = p_team AND room_id = r.id; END $$;

CREATE OR REPLACE FUNCTION public.start_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); ord int[];
BEGIN
  IF r.phase <> 'lobby' THEN RAISE EXCEPTION 'Spelet har redan startat'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.teams WHERE room_id = r.id) THEN RAISE EXCEPTION 'Inga lag ombord'; END IF;
  SELECT array_agg(id) INTO ord FROM (SELECT id FROM public.questions ORDER BY random() LIMIT r.trip_count) q;
  IF ord IS NULL THEN RAISE EXCEPTION 'Inga frågor finns'; END IF;
  DELETE FROM public.brakes WHERE room_id = r.id;
  UPDATE public.rooms SET phase = 'travel', trip_order = ord, trip_index = 0, clue_index = 0,
    paused_remaining_ms = NULL, clue_ends_at = now() + make_interval(secs => r.clue_seconds) WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.arrive(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); acc text[];
BEGIN
  IF r.phase <> 'travel' THEN RETURN; END IF;
  SELECT accept || ARRAY[destination] INTO acc FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  UPDATE public.brakes b SET correct = public.nb_is_correct(a.answer, acc)
    FROM public.brake_answers a WHERE a.brake_id = b.id AND b.room_id = r.id AND b.trip_index = r.trip_index;
  UPDATE public.brakes SET correct = false WHERE room_id = r.id AND trip_index = r.trip_index AND correct IS NULL;
  UPDATE public.rooms SET phase = 'arrival', clue_ends_at = NULL, paused_remaining_ms = NULL WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.next_clue(p_secret uuid, p_from int) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  IF r.phase <> 'travel' OR r.clue_index <> p_from THEN RETURN; END IF;
  IF r.clue_index >= 4 THEN PERFORM public.arrive(p_secret); RETURN; END IF;
  UPDATE public.rooms SET clue_index = clue_index + 1,
    clue_ends_at = CASE WHEN paused_remaining_ms IS NULL THEN now() + make_interval(secs => r.clue_seconds) ELSE clue_ends_at END,
    paused_remaining_ms = CASE WHEN paused_remaining_ms IS NULL THEN NULL ELSE r.clue_seconds * 1000 END
  WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.pause_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  IF r.phase <> 'travel' OR r.paused_remaining_ms IS NOT NULL THEN RETURN; END IF;
  UPDATE public.rooms SET paused_remaining_ms = greatest(0, (extract(epoch FROM (clue_ends_at - now())) * 1000)::int) WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.resume_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  IF r.paused_remaining_ms IS NULL THEN RETURN; END IF;
  UPDATE public.rooms SET clue_ends_at = now() + make_interval(secs => greatest(r.paused_remaining_ms, 1500) / 1000.0), paused_remaining_ms = NULL WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.toggle_correct(p_secret uuid, p_brake uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN UPDATE public.brakes SET correct = NOT coalesce(correct, false) WHERE id = p_brake AND room_id = r.id; END $$;

CREATE OR REPLACE FUNCTION public.show_scores(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  IF r.phase <> 'arrival' THEN RETURN; END IF;
  UPDATE public.rooms SET phase = CASE WHEN r.trip_index + 1 >= coalesce(array_length(r.trip_order,1),0) THEN 'final' ELSE 'scores' END WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.next_trip(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  IF r.phase <> 'scores' THEN RETURN; END IF;
  UPDATE public.rooms SET phase = 'travel', trip_index = trip_index + 1, clue_index = 0, paused_remaining_ms = NULL,
    clue_ends_at = now() + make_interval(secs => r.clue_seconds) WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.new_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
  DELETE FROM public.brakes WHERE room_id = r.id;
  UPDATE public.rooms SET phase = 'lobby', trip_order = '{}', trip_index = 0, clue_index = 0, clue_ends_at = NULL, paused_remaining_ms = NULL WHERE id = r.id;
END $$;

CREATE OR REPLACE FUNCTION public.check_host(p_code text, p_secret uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.rooms r JOIN public.room_secrets s ON s.room_id = r.id WHERE r.code = upper(p_code) AND s.host_secret = p_secret)
$$;

-- public reads
CREATE OR REPLACE FUNCTION public.get_trip(p_code text) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms; q public.questions;
BEGIN
  SELECT * INTO r FROM public.rooms WHERE code = upper(p_code);
  IF r.id IS NULL OR r.phase = 'lobby' THEN RETURN NULL; END IF;
  SELECT * INTO q FROM public.questions WHERE id = r.trip_order[r.trip_index + 1];
  IF q.id IS NULL THEN RETURN NULL; END IF;
  RETURN json_build_object(
    'trip_index', r.trip_index,
    'clues', CASE WHEN r.phase = 'travel' THEN q.clues[1:r.clue_index + 1] ELSE q.clues END,
    'destination', CASE WHEN r.phase = 'travel' THEN NULL ELSE q.destination END);
END $$;

CREATE OR REPLACE FUNCTION public.get_answers(p_code text) RETURNS TABLE(brake_id uuid, answer text) LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT b.id, a.answer FROM public.rooms r JOIN public.brakes b ON b.room_id = r.id AND b.trip_index = r.trip_index
  JOIN public.brake_answers a ON a.brake_id = b.id
  WHERE r.code = upper(p_code) AND r.phase IN ('arrival','scores','final')
$$;

-- team RPCs
CREATE OR REPLACE FUNCTION public.join_room(p_code text, p_name text) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms; nm text; base text; n int := 1; col text; tid uuid; tok uuid;
  palette text[] := ARRAY['#ff453a','#0a84ff','#30d158','#ffd60a','#bf5af2','#ff9f0a','#64d2ff','#ff375f','#5e5ce6','#ac8e68','#66d4cf','#e5e5ea'];
BEGIN
  SELECT * INTO r FROM public.rooms WHERE code = upper(p_code) FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Rummet finns inte'; END IF;
  base := left(btrim(coalesce(p_name,'')), 24);
  IF base = '' THEN RAISE EXCEPTION 'Ange ett lagnamn'; END IF;
  IF (SELECT count(*) FROM public.teams WHERE room_id = r.id) >= 12 THEN RAISE EXCEPTION 'Tåget är fullt (max 12 lag)'; END IF;
  nm := base;
  WHILE EXISTS (SELECT 1 FROM public.teams WHERE room_id = r.id AND lower(name) = lower(nm)) LOOP
    n := n + 1; nm := base || ' ' || n;
  END LOOP;
  SELECT c INTO col FROM unnest(palette) WITH ORDINALITY AS p(c, i)
    WHERE c NOT IN (SELECT color FROM public.teams WHERE room_id = r.id) ORDER BY i LIMIT 1;
  INSERT INTO public.teams(room_id, name, color) VALUES (r.id, nm, coalesce(col, palette[1])) RETURNING id INTO tid;
  INSERT INTO public.team_tokens(team_id) VALUES (tid) RETURNING token INTO tok;
  RETURN json_build_object('team_id', tid, 'token', tok);
END $$;

CREATE OR REPLACE FUNCTION public.my_team(p_token uuid) RETURNS json LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object('team_id', t.id, 'code', r.code) FROM public.team_tokens k JOIN public.teams t ON t.id = k.team_id JOIN public.rooms r ON r.id = t.room_id WHERE k.token = p_token
$$;

CREATE OR REPLACE FUNCTION public.brake(p_token uuid) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tid uuid; r public.rooms; pts int;
BEGIN
  SELECT k.team_id INTO tid FROM public.team_tokens k WHERE k.token = p_token;
  IF tid IS NULL THEN RAISE EXCEPTION 'Okänt lag'; END IF;
  SELECT rm.* INTO r FROM public.rooms rm JOIN public.teams t ON t.room_id = rm.id WHERE t.id = tid FOR UPDATE OF rm;
  IF r.phase <> 'travel' THEN RAISE EXCEPTION 'Tåget rullar inte'; END IF;
  IF r.paused_remaining_ms IS NOT NULL THEN RAISE EXCEPTION 'Pausad'; END IF;
  pts := (ARRAY[10,8,6,4,2])[r.clue_index + 1];
  INSERT INTO public.brakes(room_id, team_id, trip_index, points, clue_index) VALUES (r.id, tid, r.trip_index, pts, r.clue_index)
    ON CONFLICT (team_id, trip_index) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ni har redan bromsat'; END IF;
  UPDATE public.rooms SET last_brake = jsonb_build_object('seq', coalesce((r.last_brake->>'seq')::int, 0) + 1, 'team_id', tid, 'points', pts),
    clue_ends_at = clue_ends_at + interval '3.5 seconds' WHERE id = r.id;
  RETURN pts;
END $$;

CREATE OR REPLACE FUNCTION public.answer(p_token uuid, p_text text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tid uuid; r public.rooms; b public.brakes;
BEGIN
  SELECT k.team_id INTO tid FROM public.team_tokens k WHERE k.token = p_token;
  IF tid IS NULL THEN RAISE EXCEPTION 'Okänt lag'; END IF;
  IF p_text IS NULL OR length(btrim(p_text)) = 0 OR length(p_text) > 60 THEN RAISE EXCEPTION 'Svaret måste vara 1–60 tecken'; END IF;
  SELECT rm.* INTO r FROM public.rooms rm JOIN public.teams t ON t.room_id = rm.id WHERE t.id = tid;
  IF r.phase <> 'travel' THEN RAISE EXCEPTION 'För sent – tåget har anlänt'; END IF;
  SELECT * INTO b FROM public.brakes WHERE team_id = tid AND trip_index = r.trip_index FOR UPDATE;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Dra i nödbromsen först'; END IF;
  IF b.answered THEN RAISE EXCEPTION 'Ni har redan svarat'; END IF;
  INSERT INTO public.brake_answers(brake_id, answer) VALUES (b.id, btrim(p_text));
  UPDATE public.brakes SET answered = true WHERE id = b.id;
END $$;

REVOKE ALL ON FUNCTION public.nb_norm(text), public.nb_is_correct(text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_room(), public.set_settings(uuid,int,int), public.remove_team(uuid,uuid),
  public.start_game(uuid), public.arrive(uuid), public.next_clue(uuid,int), public.pause_game(uuid), public.resume_game(uuid),
  public.toggle_correct(uuid,uuid), public.show_scores(uuid), public.next_trip(uuid), public.new_game(uuid), public.check_host(text,uuid),
  public.get_trip(text), public.get_answers(text), public.join_room(text,text), public.my_team(uuid), public.brake(uuid), public.answer(uuid,text)
  TO anon, authenticated;

INSERT INTO public.questions(destination, accept, clues) VALUES
('Stockholm', ARRAY['Sthlm'], ARRAY['Här finns ett regalskepp som sjönk på sin jungfrufärd 1628.','Staden är byggd på fjorton öar.','Varje december delas ett berömt pris ut i stadshuset här.','Gamla stan, Södermalm och Djurgården finns här.','Sveriges huvudstad.']),
('Paris', ARRAY[]::text[], ARRAY['Ett museum här var en gång ett kungligt palats med en glaspyramid på gården.','Floden som rinner genom staden heter Seine.','Staden kallas ibland Ljusets stad.','Ett järntorn byggt till världsutställningen 1889 står här.','Frankrikes huvudstad.']),
('Kiruna', ARRAY[]::text[], ARRAY['Hela stadskärnan flyttas några kilometer österut.','Här ligger världens största underjordiska järnmalmsgruva.','Malmbanan går härifrån mot Narvik.','Ishotellet i Jukkasjärvi ligger i kommunen.','Sveriges nordligaste stad.']),
('Rom', ARRAY['Roma','Rome'], ARRAY['En liten självständig stat ligger helt inne i den här staden.','Enligt legenden grundades den av två tvillingbröder som diddes av en varg.','Man kastar mynt i Fontana di Trevi här.','Colosseum står mitt i staden.','Italiens huvudstad.']),
('Göteborg', ARRAY['Gbg','Goteborg'], ARRAY['Staden grundades 1621 av Gustav II Adolf.','Här hålls en av världens största halvmaratonlopp.','Nöjesparken Liseberg finns här.','Spårvagnarna är blå och hamnen är Skandinaviens största.','Sveriges näst största stad.']);
