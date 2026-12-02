ALTER TABLE public.rooms ADD COLUMN joins_open boolean NOT NULL DEFAULT true;
ALTER TABLE public.questions ADD COLUMN setup_room_id uuid REFERENCES public.rooms(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX questions_setup_room_idx ON public.questions(setup_room_id) WHERE setup_room_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.create_room() RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c text; rid uuid; sec uuid; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ'; i int;
BEGIN
 LOOP
 c := ''; FOR i IN 1..4 LOOP c := c || substr(letters,1+floor(random()*length(letters))::int,1); END LOOP;
 EXIT WHEN NOT EXISTS(SELECT 1 FROM public.rooms WHERE code=c); END LOOP;
 INSERT INTO public.rooms(code,joins_open) VALUES(c,false) RETURNING id INTO rid;
 INSERT INTO public.room_secrets(room_id) VALUES(rid) RETURNING host_secret INTO sec;
 RETURN json_build_object('code',c,'host_secret',sec);
END $$;
CREATE OR REPLACE FUNCTION public.join_room(p_code text,p_name text) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.rooms; nm text; base text; n int := 1; col text; tid uuid; tok uuid;
 palette text[] := ARRAY['#ff453a','#0a84ff','#30d158','#ffd60a','#bf5af2','#ff9f0a','#64d2ff','#ff375f','#5e5ce6','#ac8e68','#66d4cf','#e5e5ea'];
BEGIN
 SELECT * INTO r FROM public.rooms WHERE code=upper(p_code) FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Rummet finns inte'; END IF;
 IF NOT r.joins_open THEN RAISE EXCEPTION 'Värden förbereder spelet. Vänta tills väntrummet öppnas.'; END IF;
 base := left(btrim(coalesce(p_name,'')),24); IF base='' THEN RAISE EXCEPTION 'Ange ett lagnamn'; END IF;
 IF (SELECT count(*) FROM public.teams WHERE room_id=r.id)>=12 THEN RAISE EXCEPTION 'Spelet är fullt (max 12 lag)'; END IF;
 nm:=base; WHILE EXISTS(SELECT 1 FROM public.teams WHERE room_id=r.id AND lower(name)=lower(nm)) LOOP n:=n+1; nm:=base||' '||n; END LOOP;
 SELECT c INTO col FROM unnest(palette) WITH ORDINALITY AS p(c,i) WHERE c NOT IN(SELECT color FROM public.teams WHERE room_id=r.id) ORDER BY i LIMIT 1;
 INSERT INTO public.teams(room_id,name,color) VALUES(r.id,nm,coalesce(col,palette[1])) RETURNING id INTO tid;
 INSERT INTO public.team_tokens(team_id) VALUES(tid) RETURNING token INTO tok;
 RETURN json_build_object('team_id',tid,'token',tok);
END $$;
CREATE OR REPLACE FUNCTION public.nb_get_setup(p_secret uuid) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions;
BEGIN
 SELECT * INTO q FROM public.questions WHERE setup_room_id=r.id;
 RETURN json_build_object('code',r.code,'joins_open',r.joins_open,'phase',r.phase,'rounds',r.trip_count,'seconds',r.clue_seconds,'city',coalesce(q.destination,''),'clues',coalesce(q.clues,ARRAY['','','','','']::text[]));
END $$;
CREATE OR REPLACE FUNCTION public.nb_save_setup(p_secret uuid,p_city text,p_clues text[],p_rounds int,p_seconds int,p_open boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
 IF r.phase<>'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
 IF p_rounds NOT IN(1,3,5,8,12) OR p_seconds NOT IN(20,30,45,60) THEN RAISE EXCEPTION 'Ogiltiga inställningar'; END IF;
 IF length(btrim(coalesce(p_city,''))) NOT BETWEEN 2 AND 100 OR coalesce(array_length(p_clues,1),0)<>5 OR EXISTS(SELECT 1 FROM unnest(p_clues) c WHERE c IS NULL OR length(btrim(c)) NOT BETWEEN 1 AND 600) THEN RAISE EXCEPTION 'Ange en stad och fem ledtrådar'; END IF;
 INSERT INTO public.questions(destination,accept,clues,setup_room_id) VALUES(btrim(p_city),'{}',p_clues,r.id) ON CONFLICT(setup_room_id) WHERE setup_room_id IS NOT NULL DO UPDATE SET destination=excluded.destination,clues=excluded.clues;
 UPDATE public.rooms SET trip_count=p_rounds,clue_seconds=p_seconds,joins_open=p_open WHERE id=r.id;
END $$;
GRANT EXECUTE ON FUNCTION public.nb_get_setup(uuid),public.nb_save_setup(uuid,text,text[],integer,integer,boolean) TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.start_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); ord int[]; custom_id int;
BEGIN
 IF r.phase<>'lobby' OR NOT r.joins_open THEN RAISE EXCEPTION 'Öppna väntrummet först'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.teams WHERE room_id=r.id) THEN RAISE EXCEPTION 'Inga lag har gått med'; END IF;
 SELECT id INTO custom_id FROM public.questions WHERE setup_room_id=r.id;
 SELECT array_agg(id) INTO ord FROM (SELECT id FROM public.questions WHERE setup_room_id IS NULL AND (custom_id IS NULL OR public.nb_norm(destination)<>(SELECT public.nb_norm(destination) FROM public.questions WHERE id=custom_id)) ORDER BY random() LIMIT greatest(0,r.trip_count-CASE WHEN custom_id IS NULL THEN 0 ELSE 1 END)) q;
 IF custom_id IS NOT NULL THEN ord:=ARRAY[custom_id]||coalesce(ord,'{}'::int[]); END IF;
 IF coalesce(array_length(ord,1),0)=0 THEN RAISE EXCEPTION 'Inga frågor finns'; END IF;
 DELETE FROM public.brakes WHERE room_id=r.id;
 UPDATE public.rooms SET phase='travel',trip_order=ord,trip_index=0,clue_index=0,paused_remaining_ms=NULL,clue_ends_at=now()+make_interval(secs=>r.clue_seconds) WHERE id=r.id;
END $$;