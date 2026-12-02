ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS setup_index int NOT NULL DEFAULT 0;
DROP INDEX IF EXISTS public.questions_setup_room_idx;
CREATE UNIQUE INDEX questions_setup_room_round_idx ON public.questions(setup_room_id, setup_index) WHERE setup_room_id IS NOT NULL;
ALTER TABLE public.rooms ALTER COLUMN clue_seconds SET DEFAULT 20;
ALTER TABLE public.rooms ALTER COLUMN trip_count SET DEFAULT 5;

CREATE OR REPLACE FUNCTION public.nb_get_setup(p_secret uuid) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions;
BEGIN
 SELECT * INTO q FROM public.questions WHERE setup_room_id=r.id ORDER BY setup_index LIMIT 1;
 RETURN json_build_object('code',r.code,'joins_open',r.joins_open,'phase',r.phase,'rounds',r.trip_count,'seconds',r.clue_seconds,
  'city',coalesce(q.destination,''),'clues',coalesce(q.clues,ARRAY['','','','','']::text[]),'origin',r.origin_name,'point_enabled',r.point_enabled,
  'round_list',coalesce((SELECT json_agg(json_build_object('index',setup_index,'city',destination,'clues',clues) ORDER BY setup_index) FROM public.questions WHERE setup_room_id=r.id),'[]'::json));
END $$;

CREATE OR REPLACE FUNCTION public.nb_save_setup_rounds(p_secret uuid, p_rounds_data jsonb, p_rounds integer, p_seconds integer, p_open boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); c public.point_cities; item jsonb; i int := 0; cl text[]; city text; kept int[] := '{}';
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
  SELECT * INTO c FROM public.point_cities WHERE public.nb_norm(name)=public.nb_norm(city) LIMIT 1;
  INSERT INTO public.questions(destination,accept,clues,setup_room_id,setup_index,lat,lng) VALUES(city,'{}',cl,r.id,i,c.lat,c.lng)
   ON CONFLICT(setup_room_id,setup_index) WHERE setup_room_id IS NOT NULL DO UPDATE SET destination=excluded.destination,clues=excluded.clues,lat=excluded.lat,lng=excluded.lng;
  kept := kept||i; i:=i+1;
 END LOOP;
 IF p_open AND coalesce(array_length(kept,1),0)=0 THEN RAISE EXCEPTION 'Ange minst en stad'; END IF;
 DELETE FROM public.questions WHERE setup_room_id=r.id AND NOT (setup_index = ANY(kept));
 UPDATE public.rooms SET trip_count=p_rounds,clue_seconds=p_seconds,joins_open=p_open,point_enabled=true WHERE id=r.id;
END $$;
GRANT EXECUTE ON FUNCTION public.nb_save_setup_rounds(uuid,jsonb,integer,integer,boolean) TO anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.start_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); ord int[]; custom int[];
BEGIN
 IF r.phase<>'lobby' OR NOT r.joins_open THEN RAISE EXCEPTION 'Öppna väntrummet först'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.teams WHERE room_id=r.id) THEN RAISE EXCEPTION 'Inga lag har gått med'; END IF;
 SELECT coalesce(array_agg(id ORDER BY setup_index),'{}') INTO custom FROM (SELECT id,setup_index FROM public.questions WHERE setup_room_id=r.id ORDER BY setup_index LIMIT r.trip_count) s;
 SELECT coalesce(array_agg(id),'{}') INTO ord FROM (SELECT id FROM public.questions q WHERE setup_room_id IS NULL
   AND NOT EXISTS(SELECT 1 FROM public.questions c WHERE c.id=ANY(custom) AND public.nb_norm(c.destination)=public.nb_norm(q.destination))
   ORDER BY random() LIMIT greatest(0,r.trip_count-coalesce(array_length(custom,1),0))) q;
 ord := custom||ord;
 IF coalesce(array_length(ord,1),0)=0 THEN RAISE EXCEPTION 'Inga frågor finns'; END IF;
 DELETE FROM public.brakes WHERE room_id=r.id;
 DELETE FROM public.quiz_point_guesses WHERE room_id=r.id;
 UPDATE public.rooms SET phase='travel',trip_order=ord,trip_index=0,clue_index=0,paused_remaining_ms=NULL,clue_ends_at=now()+make_interval(secs=>r.clue_seconds) WHERE id=r.id;
END $$;