import { lazy, Suspense, useEffect, useState } from "react";
import { GlobeBoundary, hasWebGL } from "@/components/point/GlobeBoundary";
import { isBullseye } from "@/lib/point/journey";
import type { QuizPointGuess, Room, Team } from "@/lib/game/types";

const Globe = lazy(() => import("@/components/point/Globe"));
const Globe2D = lazy(() => import("@/components/point/Globe2D"));

/** Big-screen pointing round between quiz rounds: from the previous stop to this round's city. */
export function QuizPointStage({ room, teams, guesses, now }: { room: Room; teams: Team[]; guesses: QuizPointGuess[]; now: number }) {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => { setWebgl(hasWebGL()); }, []);
  const revealed = room.phase === "point_reveal";
  const round = guesses.filter((g) => g.trip_index === room.trip_index);
  const from = { name: room.point_from_name ?? room.origin_name, lat: room.point_from_lat ?? room.origin_lat, lng: room.point_from_lng ?? room.origin_lng };
  const target = room.point_to_lat != null && room.point_to_lng != null ? { name: room.point_to_name ?? "", lat: room.point_to_lat, lng: room.point_to_lng } : null;
  const arrows = revealed ? round.filter((g) => g.heading != null).map((g) => {
    const t = teams.find((x) => x.id === g.team_id);
    return { id: g.id, color: t?.color ?? "#fff", label: `${t?.name ?? "Lag"} ${Math.round(g.error_deg ?? 0)}°`, heading: g.heading ?? 0 };
  }) : [];
  const props = { origin: from, target: revealed ? target : null, revealed, arrows, spin: false };
  const left = room.point_ends_at ? Math.max(0, Math.ceil((new Date(room.point_ends_at).getTime() - now) / 1000)) : 0;
  const flat = <Suspense fallback={null}><Globe2D {...props} /></Suspense>;

  return (
    <div className="absolute inset-0 bg-[#040a1c] text-white">
      {webgl === false ? flat : webgl && <GlobeBoundary fallback={flat}><Suspense fallback={null}><Globe {...props} /></Suspense></GlobeBoundary>}
      <div className="absolute left-[4.5cqw] top-[7cqw] max-w-[40cqw] animate-rise">
        <p className="text-[1.3cqw] uppercase tracking-[0.3em] text-white/60">Pekrunda · från {from.name}</p>
        <h2 className="text-[4.4cqw] font-black leading-none">Peka mot {room.point_to_name}</h2>
        {!revealed && <p className="mt-[1cqw] font-mono text-[3cqw] font-black text-accent">{left}</p>}
      </div>
      <div className="absolute right-[4.5cqw] top-[7cqw] w-[26cqw] space-y-[0.5cqw]">
        {teams.map((t) => {
          const g = round.find((x) => x.team_id === t.id);
          return (
            <div key={t.id} className="grid grid-cols-[1cqw_minmax(0,1fr)_auto] items-center gap-[0.8cqw] rounded-[0.8cqw] bg-black/50 px-[1cqw] py-[0.5cqw] text-[1.3cqw] backdrop-blur">
              <span className="size-[0.9cqw] rounded-full" style={{ background: t.color }} />
              <span className="truncate font-bold">{t.name}</span>
              <span className="font-mono font-black">
                {revealed ? (g?.points != null ? `${isBullseye(g.error_deg) ? "◎ " : ""}+${g.points}` : "–") : g ? "Låst" : "…"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
