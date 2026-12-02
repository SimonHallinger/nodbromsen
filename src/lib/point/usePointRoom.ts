import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { PGuess, PRoom, PTeam } from "./types";

export function usePointRoom(code: string) {
  const [room, setRoom] = useState<PRoom | null>(null);
  const [teams, setTeams] = useState<PTeam[]>([]);
  const [guesses, setGuesses] = useState<PGuess[]>([]);
  const [missing, setMissing] = useState(false);
  const upper = code.toUpperCase();

  const loadTeams = useCallback(async (id: string) => {
    const { data } = await supabase.from("point_teams").select("*").eq("room_id", id).order("created_at");
    if (data) setTeams(data);
  }, []);
  const loadGuesses = useCallback(async (id: string) => {
    const { data } = await supabase.from("point_guesses").select("*").eq("room_id", id).order("created_at");
    if (data) setGuesses(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const { data } = await supabase.from("point_rooms").select("*").eq("code", upper).maybeSingle();
      if (cancelled) return;
      if (!data) { setMissing(true); return; }
      setRoom(data);
      const id = data.id;
      void loadTeams(id); void loadGuesses(id);
      channel = supabase
        .channel(`proom-${id}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "point_rooms", filter: `id=eq.${id}` }, (p) => { setRoom(p.new as PRoom); void loadGuesses(id); })
        .on("postgres_changes", { event: "*", schema: "public", table: "point_teams", filter: `room_id=eq.${id}` }, () => void loadTeams(id))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "point_teams" }, () => void loadTeams(id))
        .on("postgres_changes", { event: "*", schema: "public", table: "point_guesses", filter: `room_id=eq.${id}` }, () => void loadGuesses(id))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "point_guesses" }, () => void loadGuesses(id))
        .subscribe((s) => { if (s === "SUBSCRIBED") { void loadTeams(id); void loadGuesses(id); } });
    })();
    return () => { cancelled = true; if (channel) void supabase.removeChannel(channel); };
  }, [upper, loadTeams, loadGuesses]);

  return { room, teams, guesses, missing };
}
