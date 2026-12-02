import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePointRoom } from "@/lib/point/usePointRoom";
import { useCompass } from "@/lib/point/useCompass";
import { pointScores, type PTeam } from "@/lib/point/types";
import { errMsg } from "@/lib/game/types";

export function PointPlay({ code }: { code: string }) {
  const { room, teams, guesses, missing } = usePointRoom(code);
  const key = `pt_team_${code}`;
  const [token, setToken] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const compass = useCompass();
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
    setSent(roundKey);
    const { error } = await supabase.rpc("pt_guess", { p_token: token, p_heading: headingRef.current });
    if (error) { setSent(null); toast.error(errMsg(error)); return; }
    navigator.vibrate?.(60);
  };

  // auto-lock with the current direction when time runs out
  const endsAt = room?.round_ends_at ? new Date(room.round_ends_at).getTime() : 0;
  useEffect(() => {
    if (room?.phase === "round" && !locked && endsAt && now >= endsAt - 300) void lock();
  });

  if (missing) return <Shell><div className="text-center"><h1 className="text-2xl font-black">Rummet finns inte</h1><p className="mt-2 text-muted-foreground">Koden {code} hittades inte.</p><Link to="/" className="mt-4 inline-block underline">Till start</Link></div></Shell>;
  if (!room || !ready) return <Shell><p className="text-center text-muted-foreground">Ansluter…</p></Shell>;
  if (!token || !teamId) return <Shell><Join code={code} onJoined={(t, id) => { localStorage.setItem(key, t); setToken(t); setTeamId(id); }} /></Shell>;
  if (!me) return <Shell><div className="text-center"><p className="text-muted-foreground">Du är inte längre med i spelet.</p><button className="mt-4 underline" onClick={() => { localStorage.removeItem(key); setToken(null); setTeamId(null); }}>Gå med igen</button></div></Shell>;

  const myScore = scores.find((s) => s.team.id === me.id)?.score ?? 0;
  const needsCompass = compass.status === "idle";

  return (
    <Shell team={me} score={myScore} sub={`${code} · ${room.phase === "lobby" ? "Lobby" : `Runda ${Math.min(room.round_index + 1, room.round_count)} av ${room.round_count}`}`}>
      {needsCompass && room.phase !== "final" && (
        <div className="mb-6 rounded-3xl bg-card p-5 text-center">
          <p className="font-bold">Mobilen används som kompass</p>
          <button onClick={() => void compass.enable()} className="mt-3 w-full rounded-2xl bg-accent py-3 text-lg font-black text-accent-foreground">Slå på kompassen</button>
        </div>
      )}

      {room.phase === "lobby" && (
        <div className="text-center animate-rise">
          <div className="mx-auto grid size-24 place-items-center rounded-full text-4xl font-black text-background" style={{ background: me.color }}>{me.name.slice(0, 1).toUpperCase()}</div>
          <h1 className="mt-5 text-3xl font-black">Du är med!</h1>
          <p className="mt-2 text-muted-foreground">När en stad visas på storskärmen: håll mobilen plant och rikta toppen mot staden.</p>
          {!needsCompass && <Dial heading={heading} manual={useManual} onManual={setManual} />}
        </div>
      )}

      {room.phase === "round" && (
        <div className="flex flex-col items-center text-center">
          <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Peka mot</p>
          <h1 className="text-5xl font-black leading-tight">{room.city_name}</h1>
          <p className="mt-1 font-mono text-2xl font-black text-accent">{Math.max(0, Math.ceil((endsAt - now) / 1000))}</p>
          {!needsCompass && <Dial heading={heading} manual={useManual && !locked} onManual={setManual} />}
          {locked ? (
            <p className="mt-6 rounded-2xl bg-foreground px-6 py-4 text-xl font-black text-background">Låst! Titta på storskärmen</p>
          ) : (
            <button onClick={() => void lock()} disabled={heading == null} className="mt-6 w-full rounded-2xl bg-primary py-5 text-2xl font-black text-primary-foreground disabled:opacity-50">Peka & lås</button>
          )}
          {!useManual && !locked && <p className="mt-3 text-xs text-muted-foreground">Håll mobilen plant och håll dig borta från metall.</p>}
        </div>
      )}

      {room.phase === "reveal" && (
        <div className="text-center animate-rise">
          <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Rätt riktning mot</p>
          <h2 className="text-4xl font-black">{room.city_name}</h2>
          <div className="mt-6 rounded-3xl bg-card p-6">
            {myGuess?.error_deg != null ? (
              <><p className="text-5xl font-black text-success">+{myGuess.points} p</p><p className="mt-2 text-xl font-bold">{Math.round(myGuess.error_deg)}° fel</p></>
            ) : <p className="text-2xl font-bold text-muted-foreground">Du hann inte peka</p>}
          </div>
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

const DIRS = ["N", "Ö", "S", "V"];
function Dial({ heading, manual, onManual }: { heading: number | null; manual: boolean; onManual: (h: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const setFromPointer = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const a = (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI;
    onManual((a + 360) % 360);
  };
  const h = heading ?? 0;
  return (
    <div className="mt-6 flex flex-col items-center">
      <div ref={ref} className={`relative size-60 rounded-full border-4 border-border bg-card shadow-inner ${manual ? "touch-none cursor-grab" : ""}`}
        onPointerDown={manual ? (e) => { e.currentTarget.setPointerCapture(e.pointerId); setFromPointer(e); } : undefined}
        onPointerMove={manual ? (e) => { if (e.buttons || e.pressure) setFromPointer(e); } : undefined}>
        {/* compass rose rotates so N stays north; the needle points where the phone points */}
        <div className="absolute inset-0" style={{ transform: `rotate(${manual ? 0 : -h}deg)`, transition: "transform .15s linear" }}>
          {DIRS.map((d, i) => (
            <span key={d} className={`absolute top-1/2 left-1/2 font-mono text-lg font-black ${d === "N" ? "text-primary" : "text-muted-foreground"}`}
              style={{ transform: `translate(-50%,-50%) rotate(${i * 90}deg) translateY(-100px) rotate(${-(i * 90)}deg)` }}>{d}</span>
          ))}
        </div>
        <div className="absolute top-1/2 left-1/2 h-24 w-3 -translate-x-1/2 -translate-y-full rounded-t-full bg-accent"
          style={{ transformOrigin: "50% 100%", transform: `translate(-50%,-100%) rotate(${manual ? h : 0}deg)` }} />
        <div className="absolute top-1/2 left-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" />
      </div>
      <p className="mt-2 font-mono text-xl font-black">{heading == null ? "–" : `${Math.round(h)}°`}</p>
      {manual && <p className="text-xs text-muted-foreground">Ingen kompass hittades – dra i ratten för att välja riktning</p>}
    </div>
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
      <button disabled={busy || !name.trim()} className="mt-4 w-full rounded-2xl bg-primary py-4 text-xl font-black text-primary-foreground disabled:opacity-50">{busy ? "Går med…" : "Gå med"}</button>
    </form>
  );
}
