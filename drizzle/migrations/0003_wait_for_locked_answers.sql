CREATE OR REPLACE FUNCTION public.arrive(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.rooms := public.nb_host_room(p_secret); acc text[];
BEGIN
  IF r.phase <> 'travel' THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.brakes WHERE room_id = r.id AND trip_index = r.trip_index AND NOT answered) THEN RETURN; END IF;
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
  IF EXISTS (SELECT 1 FROM public.brakes WHERE room_id = r.id AND trip_index = r.trip_index AND NOT answered) THEN RETURN; END IF;
  IF r.clue_index >= 4 THEN PERFORM public.arrive(p_secret); RETURN; END IF;
  UPDATE public.rooms SET clue_index = clue_index + 1,
    clue_ends_at = CASE WHEN paused_remaining_ms IS NULL THEN now() + make_interval(secs => r.clue_seconds) ELSE clue_ends_at END,
    paused_remaining_ms = CASE WHEN paused_remaining_ms IS NULL THEN NULL ELSE r.clue_seconds * 1000 END
  WHERE id = r.id;
END $$;
GRANT EXECUTE ON FUNCTION public.arrive(uuid), public.next_clue(uuid,int) TO anon, authenticated;