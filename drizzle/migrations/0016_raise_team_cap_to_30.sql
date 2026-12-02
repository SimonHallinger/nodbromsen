CREATE OR REPLACE FUNCTION public.join_room(p_code text, p_name text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.rooms; nm text; base text; n int := 1; col text; tid uuid; tok uuid;
  palette text[] := ARRAY['#ff453a','#0a84ff','#30d158','#ffd60a','#bf5af2','#ff9f0a','#64d2ff','#ff375f','#5e5ce6','#ac8e68','#66d4cf','#e5e5ea','#ff6b35','#7ae582','#c77dff','#00a86b','#e63946','#457b9d','#f4a261','#2a9d8f','#e9c46a','#8338ec','#ff006e','#3a86ff','#80ed99','#fb8500','#386fa4','#6a994e','#bc6c25','#adb5bd'];
BEGIN
  SELECT * INTO r FROM public.rooms WHERE code=upper(p_code) FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Rummet finns inte'; END IF;
  IF NOT r.joins_open THEN RAISE EXCEPTION 'Värden förbereder spelet. Vänta tills väntrummet öppnas.'; END IF;
  base := left(btrim(coalesce(p_name,'')),24); IF base='' THEN RAISE EXCEPTION 'Ange ett lagnamn'; END IF;
  IF (SELECT count(*) FROM public.teams WHERE room_id=r.id)>=30 THEN RAISE EXCEPTION 'Spelet är fullt (max 30 lag)'; END IF;
  nm:=base; WHILE EXISTS(SELECT 1 FROM public.teams WHERE room_id=r.id AND lower(name)=lower(nm)) LOOP n:=n+1; nm:=base||' '||n; END LOOP;
  SELECT c INTO col FROM unnest(palette) WITH ORDINALITY AS p(c,i) WHERE c NOT IN(SELECT color FROM public.teams WHERE room_id=r.id) ORDER BY i LIMIT 1;
  INSERT INTO public.teams(room_id,name,color) VALUES(r.id,nm,coalesce(col,palette[1])) RETURNING id INTO tid;
  INSERT INTO public.team_tokens(team_id) VALUES(tid) RETURNING token INTO tok;
  RETURN json_build_object('team_id',tid,'token',tok);
END $function$;

CREATE OR REPLACE FUNCTION public.pt_join(p_code text, p_name text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.point_rooms; nm text; base text; n int := 1; col text; tid uuid; tok uuid;
  palette text[] := ARRAY['#ff453a','#0a84ff','#30d158','#ffd60a','#bf5af2','#ff9f0a','#64d2ff','#ff375f','#5e5ce6','#ac8e68','#66d4cf','#e5e5ea','#ff6b35','#7ae582','#c77dff','#00a86b','#e63946','#457b9d','#f4a261','#2a9d8f','#e9c46a','#8338ec','#ff006e','#3a86ff','#80ed99','#fb8500','#386fa4','#6a994e','#bc6c25','#adb5bd'];
BEGIN
  SELECT * INTO r FROM public.point_rooms WHERE code = upper(p_code) FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Rummet finns inte'; END IF;
  base := left(btrim(coalesce(p_name,'')), 24);
  IF base = '' THEN RAISE EXCEPTION 'Ange ett namn'; END IF;
  IF (SELECT count(*) FROM public.point_teams WHERE room_id = r.id) >= 30 THEN RAISE EXCEPTION 'Spelet är fullt (max 30)'; END IF;
  nm := base;
  WHILE EXISTS (SELECT 1 FROM public.point_teams WHERE room_id = r.id AND lower(name) = lower(nm)) LOOP n := n + 1; nm := base || ' ' || n; END LOOP;
  SELECT c INTO col FROM unnest(palette) WITH ORDINALITY AS p(c, i) WHERE c NOT IN (SELECT color FROM public.point_teams WHERE room_id = r.id) ORDER BY i LIMIT 1;
  INSERT INTO public.point_teams(room_id, name, color) VALUES (r.id, nm, coalesce(col, palette[1])) RETURNING id INTO tid;
  INSERT INTO public.point_team_tokens(team_id) VALUES (tid) RETURNING token INTO tok;
  RETURN json_build_object('team_id', tid, 'token', tok);
END $function$;