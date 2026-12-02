CREATE OR REPLACE FUNCTION public.nb_get_setup(p_secret uuid) RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); q public.questions;
BEGIN
 SELECT * INTO q FROM public.questions WHERE setup_room_id=r.id ORDER BY setup_index LIMIT 1;
 RETURN json_build_object('code',r.code,'joins_open',r.joins_open,'phase',r.phase,'rounds',r.trip_count,'seconds',r.clue_seconds,
  'city',coalesce(q.destination,''),'clues',coalesce(q.clues,ARRAY['','','','','']::text[]),'origin',r.origin_name,'point_enabled',r.point_enabled,
  'round_list',coalesce((SELECT json_agg(json_build_object('index',setup_index,'city',destination,'clues',clues,'lat',lat,'lng',lng) ORDER BY setup_index) FROM public.questions WHERE setup_room_id=r.id),'[]'::json));
END $$;

CREATE OR REPLACE FUNCTION public.nb_bank_rounds(p_secret uuid, p_count integer, p_exclude text[] DEFAULT '{}') RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
 IF r.phase<>'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
 RETURN coalesce((SELECT json_agg(json_build_object('city',destination,'clues',clues,'lat',lat,'lng',lng)) FROM (
   SELECT DISTINCT ON (public.nb_norm(destination)) destination,clues,lat,lng,random() rnd FROM public.questions
   WHERE setup_room_id IS NULL AND array_length(clues,1)=5
     AND NOT public.nb_norm(destination) = ANY(SELECT public.nb_norm(x) FROM unnest(coalesce(p_exclude,'{}')) x)
   ORDER BY public.nb_norm(destination), random()) s ORDER BY rnd LIMIT least(greatest(p_count,0),12)),'[]'::json);
END $$;
GRANT EXECUTE ON FUNCTION public.nb_bank_rounds(uuid,integer,text[]) TO anon,authenticated,service_role;