ALTER TABLE public.point_rooms ADD COLUMN origin_name text NOT NULL DEFAULT 'Göteborg', ADD COLUMN origin_lat double precision NOT NULL DEFAULT 57.7089, ADD COLUMN origin_lng double precision NOT NULL DEFAULT 11.9746, ADD COLUMN city_country text, ADD COLUMN distance_km double precision;
ALTER TABLE public.point_cities ADD COLUMN country text;
UPDATE public.point_cities SET country = CASE name
WHEN 'New York' THEN 'USA' WHEN 'Tokyo' THEN 'Japan' WHEN 'Kapstaden' THEN 'Sydafrika' WHEN 'Sydney' THEN 'Australien' WHEN 'Rio de Janeiro' THEN 'Brasilien' WHEN 'Kairo' THEN 'Egypten' WHEN 'Reykjavik' THEN 'Island' WHEN 'Kiruna' THEN 'Sverige' WHEN 'London' THEN 'Storbritannien' WHEN 'Paris' THEN 'Frankrike' WHEN 'Rom' THEN 'Italien' WHEN 'Madrid' THEN 'Spanien' WHEN 'Berlin' THEN 'Tyskland' WHEN 'Moskva' THEN 'Ryssland' WHEN 'Istanbul' THEN 'Turkiet' WHEN 'Aten' THEN 'Grekland' WHEN 'Helsingfors' THEN 'Finland' WHEN 'Oslo' THEN 'Norge' WHEN 'Köpenhamn' THEN 'Danmark' WHEN 'Stockholm' THEN 'Sverige' WHEN 'Malmö' THEN 'Sverige' WHEN 'Dubai' THEN 'Förenade Arabemiraten' WHEN 'Mumbai' THEN 'Indien' WHEN 'Peking' THEN 'Kina' WHEN 'Bangkok' THEN 'Thailand' WHEN 'Singapore' THEN 'Singapore' WHEN 'Los Angeles' THEN 'USA' WHEN 'Mexico City' THEN 'Mexiko' WHEN 'Buenos Aires' THEN 'Argentina' WHEN 'Lima' THEN 'Peru' WHEN 'Nairobi' THEN 'Kenya' WHEN 'Lagos' THEN 'Nigeria' WHEN 'Marrakech' THEN 'Marocko' WHEN 'Toronto' THEN 'Kanada' WHEN 'Anchorage' THEN 'USA' WHEN 'Honolulu' THEN 'USA' WHEN 'Auckland' THEN 'Nya Zeeland' WHEN 'Nuuk' THEN 'Grönland' WHEN 'Kathmandu' THEN 'Nepal' WHEN 'Seoul' THEN 'Sydkorea' WHEN 'Havanna' THEN 'Kuba' ELSE NULL END;
CREATE OR REPLACE FUNCTION public.pt_begin_round(p_room uuid, p_idx int) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms; cname text; prev public.point_cities;
BEGIN
 SELECT * INTO r FROM public.point_rooms WHERE id = p_room FOR UPDATE;
 SELECT name INTO cname FROM public.point_cities WHERE id = r.city_order[p_idx + 1];
 IF p_idx > 0 THEN SELECT * INTO prev FROM public.point_cities WHERE id = r.city_order[p_idx]; END IF;
 UPDATE public.point_rooms SET phase = 'round', round_index = p_idx, city_name = cname, city_lat = NULL, city_lng = NULL, city_country = NULL, distance_km = NULL,
 origin_name = coalesce(prev.name, 'Göteborg'), origin_lat = coalesce(prev.lat, 57.7089), origin_lng = coalesce(prev.lng, 11.9746),
 round_ends_at = now() + make_interval(secs => r.round_seconds) WHERE id = p_room;
END $$;
CREATE OR REPLACE FUNCTION public.pt_reveal(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret); c public.point_cities; truth float8; km float8;
BEGIN
 IF r.phase <> 'round' THEN RETURN; END IF;
 SELECT * INTO c FROM public.point_cities WHERE id = r.city_order[r.round_index + 1];
 truth := public.pt_bearing(r.origin_lat, r.origin_lng, c.lat, c.lng);
 km := 6371 * acos(least(1.0, greatest(-1.0, sin(radians(r.origin_lat))*sin(radians(c.lat)) + cos(radians(r.origin_lat))*cos(radians(c.lat))*cos(radians(c.lng-r.origin_lng)))));
 UPDATE public.point_guesses g SET heading = x.heading, error_deg = public.pt_angle_diff(x.heading, truth), points = public.pt_points(public.pt_angle_diff(x.heading, truth))
 FROM public.point_guess_raw x WHERE x.guess_id = g.id AND g.room_id = r.id AND g.round_index = r.round_index;
 UPDATE public.point_rooms SET phase = 'reveal', round_ends_at = NULL, city_lat = c.lat, city_lng = c.lng, city_country = c.country, distance_km = km WHERE id = r.id;
END $$;
CREATE OR REPLACE FUNCTION public.pt_new_game(p_secret uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.point_rooms := public.pt_host_room(p_secret);
BEGIN
 DELETE FROM public.point_guesses WHERE room_id = r.id;
 UPDATE public.point_rooms SET phase = 'lobby', round_index = 0, round_ends_at = NULL, city_order = '{}', city_name = NULL, city_lat = NULL, city_lng = NULL, city_country = NULL, distance_km = NULL,
 origin_name = 'Göteborg', origin_lat = 57.7089, origin_lng = 11.9746 WHERE id = r.id;
END $$;
REVOKE EXECUTE ON FUNCTION public.pt_begin_round(uuid,int) FROM PUBLIC, anon, authenticated;