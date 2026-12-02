import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Brake, QuizPointGuess, Room, Team, Trip } from "./types";

export function useRoom(code: string) {
  const [room, setRoom] = useState<Room | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [brakes, setBrakes] = useState<Brake[]>([]);
  const [missing, setMissing] = useState(false);
  const [pointGuesses, setPointGuesses] = useState<QuizPointGuess[]>([]);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const upper = code.toUpperCase();

  const loadTeams = useCallback(async (roomId: string) => {
    const { data } = await supabase.from("teams").select("*").eq("room_id", roomId).order("created_at");
    if (data) setTeams(data);
  }, []);
  const loadBrakes = useCallback(async (roomId: string) => {
    const { data } = await supabase.from("brakes").select("*").eq("room_id", roomId).order("created_at");
    if (data) setBrakes(data);
  }, []);

  const loadPoints = useCallback(async (roomId: string) => {
    const { data } = await supabase.from("quiz_point_guesses").select("*").eq("room_id", roomId);
    if (data) setPointGuesses(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const { data } = await supabase.from("rooms").select("*").eq("code", upper).maybeSingle();
      if (cancelled) return;
      if (!data) { setMissing(true); return; }
      setRoom(data);
      void loadTeams(data.id);
      void loadBrakes(data.id);
      void loadPoints(data.id);
      const id = data.id;
      channel = supabase
        .channel(`room-${id}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${id}` },
          (p) => setRoom(p.new as Room))
        .on("postgres_changes", { event: "*", schema: "public", table: "teams", filter: `room_id=eq.${id}` },
          () => void loadTeams(id))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "teams" }, () => void loadTeams(id))
        .on("postgres_changes", { event: "*", schema: "public", table: "brakes", filter: `room_id=eq.${id}` },
          () => void loadBrakes(id))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "brakes" }, () => void loadBrakes(id))
        .on("postgres_changes", { event: "*", schema: "public", table: "quiz_point_guesses", filter: `room_id=eq.${id}` },
          () => void loadPoints(id))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "quiz_point_guesses" }, () => void loadPoints(id))
        .subscribe((status) => {
          if (status === "SUBSCRIBED") { void loadTeams(id); void loadBrakes(id); void loadPoints(id); }
        });
    })();
    return () => { cancelled = true; if (channel) void supabase.removeChannel(channel); };
  }, [upper, loadTeams, loadBrakes, loadPoints]);

  const phase = room?.phase;
  const tripIdx = room?.trip_index;
  const clueIdx = room?.clue_index;
  useEffect(() => {
    if (!phase || phase === "lobby") { setTrip(null); return; }
    let c = false;
    void supabase.rpc("get_trip", { p_code: upper }).then(({ data }) => { if (!c) setTrip((data as Trip | null) ?? null); });
    return () => { c = true; };
  }, [upper, phase, tripIdx, clueIdx]);

  useEffect(() => {
    if (phase === "lobby" || phase === "travel" || !phase) { setAnswers({}); return; }
    let c = false;
    void supabase.rpc("get_answers", { p_code: upper }).then(({ data }) => {
      if (c || !data) return;
      setAnswers(Object.fromEntries(data.map((r) => [r.brake_id, r.answer])));
    });
    return () => { c = true; };
  }, [upper, phase, tripIdx, brakes.length]);

  return { room, teams, brakes, trip, answers, missing, pointGuesses };
}
