import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { LockKeyhole, ArrowLeft, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Radar } from "@/components/point/Radar";
import { useCompass } from "@/lib/point/useCompass";
import { bearing } from "@/lib/point/scoring";
import { correction } from "@/lib/point/journey";
import { vibratePoint } from "@/lib/point/feedback";
import { errMsg, type QuizPointGuess, type Room } from "@/lib/game/types";

/** Phone view for the pointing round between quiz rounds. */
export function QuizPointPlay({ room, token, guess, now }: { room: Room; token: string; guess: QuizPointGuess | undefined; now: number }) {
  const compass = useCompass();
  const [manual, setManual] = useState(0);
  const [sent, setSent] = useState<number | null>(null);
  const useManual = compass.status === "denied" || compass.status === "unsupported";
  const heading = useManual ? manual : compass.heading;
  const ref = useRef<number | null>(null); ref.current = heading;
  const locked = Boolean(guess) || sent === room.trip_index;
  const endsAt = room.point_ends_at ? new Date(room.point_ends_at).getTime() : 0;
  const from = room.point_from_name ?? room.origin_name;

  const lock = async () => {
    if (locked || ref.current == null) return;
    setSent(room.trip_index);
    const { error } = await supabase.rpc("nb_point_guess", { p_token: token, p_heading: ref.current });
    if (error) { setSent(null); toast.error(errMsg(error)); return; }
    vibratePoint([35, 35, 70]);
  };
  useEffect(() => {
    if (room.phase === "point" && !locked && endsAt && now >= endsAt - 400 && ref.current != null) void lock();
  });

  if (room.phase === "point_reveal") {
    const truth = room.point_from_lat != null && room.point_to_lat != null && room.point_from_lng != null && room.point_to_lng != null
      ? bearing(room.point_from_lat, room.point_from_lng, room.point_to_lat, room.point_to_lng) : null;
    const turn = truth != null && guess?.heading != null ? correction(guess.heading, truth) : null;
    return (
      <div className="text-center animate-rise">
        <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Från {from} mot</p>
        <h2 className="text-4xl font-black">{room.point_to_name}</h2>
        {guess?.heading != null && truth != null && <Radar heading={guess.heading} truth={truth} locked />}
        {guess?.error_deg != null
          ? <><p className="mt-4 text-5xl font-black text-success">+{guess.points} p</p><p className="mt-2 text-xl font-bold">{guess.error_deg.toFixed(1)}° fel</p></>
          : <p className="mt-6 text-2xl font-bold text-muted-foreground">Ni hann inte peka</p>}
        {turn != null && Math.abs(turn) >= 0.05 && <p className="mt-3 flex items-center justify-center gap-2 text-lg font-bold">{turn > 0 ? <ArrowRight className="size-5" /> : <ArrowLeft className="size-5" />} {Math.abs(turn).toFixed(1)}° åt {turn > 0 ? "höger" : "vänster"}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Pekrunda · från {from}</p>
      <h1 className="text-5xl font-black leading-tight">{room.point_to_name}</h1>
      <p className="mt-1 font-mono text-2xl font-black text-accent">{Math.max(0, Math.ceil((endsAt - now) / 1000))}</p>
      {compass.status === "idle" ? (
        <Button onClick={() => void compass.enable()} className="mt-6 w-full rounded-2xl bg-accent py-4 text-lg font-black text-accent-foreground">Slå på kompassen</Button>
      ) : <Radar heading={heading} manual={useManual && !locked} locked={locked} onManual={setManual} />}
      {locked
        ? <p className="mt-6 rounded-2xl bg-foreground px-6 py-4 text-xl font-black text-background">Låst! Titta på storskärmen</p>
        : <Button onClick={() => void lock()} disabled={heading == null} className="mt-6 w-full rounded-2xl bg-primary py-5 text-2xl font-black text-primary-foreground disabled:opacity-50"><LockKeyhole /> Peka & lås</Button>}
      {!useManual && !locked && <p className="mt-3 text-xs text-muted-foreground">Håll mobilen plant och rikta toppen mot staden.</p>}
    </div>
  );
}
