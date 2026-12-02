CREATE OR REPLACE FUNCTION public.nb_bank_rounds(p_secret uuid, p_count integer, p_exclude text[] DEFAULT '{}') RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret);
BEGIN
 IF r.phase<>'lobby' OR r.joins_open THEN RAISE EXCEPTION 'Inställningarna är redan klara'; END IF;
 RETURN coalesce((SELECT json_agg(json_build_object('city',destination,'clues',clues,'lat',lat,'lng',lng)) FROM (
   SELECT * FROM (
     SELECT DISTINCT ON (public.nb_norm(destination)) destination,clues,lat,lng FROM public.questions
     WHERE setup_room_id IS NULL AND array_length(clues,1)=5
       AND NOT public.nb_norm(destination) = ANY(SELECT public.nb_norm(x) FROM unnest(coalesce(p_exclude,'{}')) x)
     ORDER BY public.nb_norm(destination), random()) d
   ORDER BY random() LIMIT least(greatest(p_count,0),12)) s),'[]'::json);
END $$;