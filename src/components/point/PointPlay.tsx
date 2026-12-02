import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePointRoom } from "@/lib/point/usePointRoom";
import { useCompass } from "@/lib/point/useCompass";
import { pointScores, type PTeam } from "@/lib/point/types";
import { errMsg } from "@/lib/game/types";
import { Button } from "@/components/ui/button";
import { Crosshair, LockKeyhole, Volume2, VolumeX, ArrowLeft, ArrowRight } from "lucide-react";
import { Radar } from "./Radar";
import { bearing } from "@/lib/point/scoring";
import { correction, isBullseye, roundOrigin } from "@/lib/point/journey";
import { enablePointAudio, pointSound, vibratePoint } from "@/lib/point/feedback";

export function PointPlay({ code }: { code: string }) {
  const { room, teams, guesses, missing } = usePointRoom(code);
  const key = `pt_team_${code}`;
  const [token, setToken] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const compass = useCompass();
  const [sound, setSound] = useState(true);
  const feedbackRound = useRef("");
  const haptic = useRef({ heading: 0, time: 0 });
  const [manual, setManual] = useState(0);
  const useManual = compass.status === "denied" || compass.status === "unsupported";
  const heading = useManual ? manual : compass.heading;
  const headingRef = useRef<number | null>(null);
  headingRef.current = heading;

  useEffect(() => {
    const t = localStorage.getItem(key);
    if (!t) { setReady(true); return; }
    void supabase.rpc("pt_my_team", { p_token: t }).then(({ data }) => {
      const d = data as { team_id: string; code: string } | null;
      if (d && d.code === code) { setToken(t); setTeamId(d.team_id); } else localStorage.removeItem(key);
      setReady(true);
    });
  }, [code, key]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(i); }, []);

  const me = teams.find((t) => t.id === teamId);
  const scores = useMemo(() => pointScores(teams, guesses), [teams, guesses]);
  const myGuess = room ? guesses.find((g) => g.team_id === teamId && g.round_index === room.round_index) : undefined;
  const [sent, setSent] = useState<string | null>(null);
  const roundKey = room ? `${room.id}-${room.round_index}` : "";
  const locked = Boolean(myGuess) || sent === roundKey;

  const lock = async () => {
    if (!token || locked || headingRef.current == null) return;
    if (sound) enablePointAudio();
    setSent(roundKey);
    const { error } = await supabase.rpc("pt_guess", { p_token: token, p_heading: headingRef.current });
    if (error) { setSent(null); toast.error(errMsg(error)); return; }
    vibratePoint([35, 35, 70]);
    if (sound) pointSound("lock");
  };

  // auto-lock with the current direction when time runs out
  const endsAt = room?.round_ends_at ? new Date(room.round_ends_at).getTime() : 0;
  useEffect(() => {
    if (room?.phase === "round" && !locked && endsAt && now >= endsAt - 300) void lock();
  });

  useEffect(() => {
    if (room?.phase !== "round" || locked || heading == null) return;
    const time = performance.now();
    if (Math.abs(correction(haptic.current.heading, heading)) >= 8 && time - haptic.current.time > 100) {
      vibratePoint(8); haptic.current = { heading, time };
    }
  }, [heading, locked, room?.phase]);
  useEffect(() => {
    if (room?.phase !== "reveal" || !isBullseye(myGuess?.error_deg) || feedbackRound.current === roundKey) return;
    feedbackRound.current = roundKey;
    vibratePoint([60, 40, 60, 40, 150]);
    if (sound) pointSound("bullseye");
  }, [room?.phase, myGuess?.error_deg, roundKey, sound]);

  if (missing) return <Shell><div className="text-center"><h1 className="text-2xl font-black">Rummet finns inte</h1><p className="mt-2 text-muted-foreground">Koden {code} hittades inte.</p><Link to="/" className="mt-4 inline-block underline">Till start</Link></div></Shell>;
  if (!room || !ready) return <Shell><p className="text-center text-muted-foreground">Ansluter…</p></Shell>;
  if (!token || !teamId) return <Shell><Join code={code} onJoined={(t, id) => { localStorage.setItem(key, t); setToken(t); setTeamId(id); }} /></Shell>;
  if (!me) return <Shell><div className="text-center"><p className="text-muted-foreground">Du är inte längre med i spelet.</p><Button className="h-auto mt-4 underline" onClick={() => { localStorage.removeItem(key); setToken(null); setTeamId(null); }}>Gå med igen</Button></div></Shell>;

  const myScore = scores.find((s) => s.team.id === me.id)?.score ?? 0;
  const needsCompass = compass.status === "idle";
  const origin = roundOrigin(room);
  const truth = room.phase === "reveal" && room.city_lat != null && room.city_lng != null
    ? bearing(origin.lat, origin.lng, room.city_lat, room.city_lng) : null;
  const turn = truth != null && myGuess?.heading != null ? correction(myGuess.heading, truth) : null;

  return (
    <Shell team={me} score={myScore} sub={`${code} · ${room.phase === "lobby" ? "Lobby" : `Runda ${Math.min(room.round_index + 1, room.round_count)} av ${room.round_count}`}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground">Från {origin.name}</span>
        <Button variant="ghost" size="icon" aria-label={sound ? "Stäng av ljud" : "Slå på ljud"} title={sound ? "Stäng av ljud" : "Slå på ljud"}
          onClick={() => { if (!sound) enablePointAudio(); setSound(!sound); }}>
          {sound ? <Volume2 /> : <VolumeX />}
        </Button>
      </div>
      {needsCompass && (room.phase === "lobby" || room.phase === "round") && (
        <div className="mb-6 rounded-3xl bg-card p-5 text-center">
          <p className="font-bold">Mobilen används som kompass</p>
          <Button onClick={() => { if (sound) enablePointAudio(); void compass.enable(); }} className="mt-3 w-full rounded-2xl bg-accent py-3 text-lg font-black text-accent-foreground">Slå på kompassen</Button>
        </div>
      )}

      {room.phase === "lobby" && (
        <div className="text-center animate-rise">
          <div className="mx-auto grid size-24 place-items-center rounded-full text-4xl font-black text-background" style={{ background: me.color }}>{me.name.slice(0, 1).toUpperCase()}</div>
          <h1 className="mt-5 text-3xl font-black">Du är med!</h1>
          <p className="mt-2 text-muted-foreground">När en stad visas på storskärmen: håll mobilen plant och rikta toppen mot staden.</p>
          {!needsCompass && <Radar heading={heading} manual={useManual} onManual={setManual} />}
        </div>
      )}

      {room.phase === "round" && (
        <div className="flex flex-col items-center text-center">
          <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Peka mot</p>
          <h1 className="text-5xl font-black leading-tight">{room.city_name}</h1>
          <p className="mt-2 font-mono text-xs text-muted-foreground">{origin.lat.toFixed(2)}° · {origin.lng.toFixed(2)}°</p>
          <p className="mt-1 font-mono text-2xl font-black text-accent">{Math.max(0, Math.ceil((endsAt - now) / 1000))}</p>
          {!needsCompass && <Radar heading={heading} manual={useManual && !locked} locked={locked} onManual={setManual} />}
          {locked ? (
            <p className="mt-6 rounded-2xl bg-foreground px-6 py-4 text-xl font-black text-background">Låst! Titta på storskärmen</p>
          ) : (
            <Button onClick={() => void lock()} disabled={heading == null} className="mt-6 w-full rounded-2xl bg-primary py-5 text-2xl font-black text-primary-foreground disabled:opacity-50"><LockKeyhole /> Peka & lås</Button>
          )}
          {!useManual && !locked && <p className="mt-3 text-xs text-muted-foreground">Håll mobilen plant och håll dig borta från metall.</p>}
        </div>
      )}

      {room.phase === "reveal" && (
        <div className="text-center animate-rise">
          <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Rätt riktning mot</p>
          <h2 className="text-4xl font-black">{room.city_name}</h2>
          {myGuess?.heading != null && truth != null && <Radar heading={myGuess.heading} truth={truth} locked />}
          {isBullseye(myGuess?.error_deg) && <div className="bullseye-award mt-4 flex items-center justify-center gap-2 font-mono text-xl font-black text-gold"><Crosshair /> BULLSEYE!</div>}
          <div className="mt-5 border-t border-border pt-5">
            {myGuess?.error_deg != null ? (
              <><p className="text-5xl font-black text-success">+{myGuess.points} p</p><p className="mt-2 text-xl font-bold">{myGuess.error_deg.toFixed(1)}° fel</p></>
            ) : <p className="text-2xl font-bold text-muted-foreground">Du hann inte peka</p>}
          </div>
          {turn != null && <p className="mt-3 flex items-center justify-center gap-2 text-lg font-bold">
            {Math.abs(turn) < 0.05 ? "Du pekade exakt rätt!" : <>{turn > 0 ? <ArrowRight className="size-5" /> : <ArrowLeft className="size-5" />} {Math.abs(turn).toFixed(1)}° åt {turn > 0 ? "höger" : "vänster"}</>}
          </p>}
          <p className="mt-4 font-bold">Plats {scores.findIndex((s) => s.team.id === me.id) + 1} av {scores.length}</p>
        </div>
      )}

      {room.phase === "final" && (
        <div className="animate-rise">
          <p className="text-center text-sm uppercase tracking-[0.3em] text-muted-foreground">Slutställning</p>
          <h2 className="text-center text-4xl font-black">Plats {scores.findIndex((s) => s.team.id === me.id) + 1} av {scores.length}</h2>
          {scores[0] && <p className="mt-1 text-center text-lg font-bold text-gold">{scores[0].team.name} vinner!</p>}
          <ol className="mt-6 space-y-2">
            {scores.map((s, i) => (
              <li key={s.team.id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${s.team.id === me.id ? "bg-foreground text-background" : "bg-card"}`}>
                <span className="w-5 font-mono opacity-60">{i + 1}</span>
                <span className="size-3 shrink-0 rounded-full" style={{ background: s.team.color }} />
                <span className="min-w-0 flex-1 truncate font-bold">{s.team.name}</span>
                <span className="font-mono font-black">{s.score}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children, team, score, sub }: { children: React.ReactNode; team?: PTeam; score?: number; sub?: string }) {
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      {team ? (
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3" style={{ boxShadow: `inset 0 3px 0 ${team.color}` }}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="size-3 shrink-0 rounded-full" style={{ background: team.color }} />
            <div className="min-w-0"><p className="truncate font-black leading-tight">{team.name}</p><p className="font-mono text-xs text-muted-foreground">{sub}</p></div>
          </div>
          <div className="text-right"><p className="font-mono text-2xl font-black leading-none">{score}</p><p className="text-[10px] uppercase tracking-widest text-muted-foreground">poäng</p></div>
        </header>
      ) : <header className="px-4 py-4 text-center font-black tracking-tight">Peka på staden</header>}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-8">{children}</div>
    </main>
  );
}

function Join({ code, onJoined }: { code: string; onJoined: (token: string, id: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="animate-rise" onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return;
      setBusy(true);
      const { data, error } = await supabase.rpc("pt_join", { p_code: code, p_name: name });
      setBusy(false);
      if (error || !data) { toast.error(errMsg(error)); return; }
      const d = data as { token: string; team_id: string };
      onJoined(d.token, d.team_id);
    }}>
      <p className="text-center font-mono text-sm tracking-[0.3em] text-accent">RUM {code}</p>
      <h1 className="mt-1 text-center text-4xl font-black">Var med och peka</h1>
      <label htmlFor="pt-name" className="mt-8 block text-sm font-bold text-muted-foreground">Ditt namn eller lagnamn</label>
      <input id="pt-name" value={name} onChange={(e) => setName(e.target.value.slice(0, 24))} maxLength={24} autoFocus placeholder="T.ex. Kompassrosen"
        className="mt-2 w-full rounded-2xl border border-input bg-card px-4 py-4 text-xl font-bold outline-hidden focus:border-ring" />
      <Button type="submit" disabled={busy || !name.trim()} className="h-auto mt-4 w-full rounded-2xl bg-primary py-4 text-xl font-black text-primary-foreground disabled:opacity-50">{busy ? "Går med…" : "Gå med"}</Button>
    </form>
  );
}
