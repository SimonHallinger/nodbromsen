import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useRoom } from "@/lib/game/useRoom";
import { POINTS, errMsg, scoresFor, type Team } from "@/lib/game/types";
import { canJoinGame } from "@/lib/game/setup";
import { QuizPointPlay } from "@/components/game/QuizPointPlay";

export function PlayScreen({ code }: { code: string }) {
  const { room, teams, brakes, trip, answers, missing, pointGuesses } = useRoom(code);
  const storageKey = `nb_team_${code}`;
  const [token, setToken] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [kicked, setKicked] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem(storageKey);
    if (!t) { setReady(true); return; }
    void supabase.rpc("my_team", { p_token: t }).then(({ data }) => {
      const d = data as { team_id: string; code: string } | null;
      if (d && d.code === code) { setToken(t); setTeamId(d.team_id); }
      else localStorage.removeItem(storageKey);
      setReady(true);
    });
  }, [code, storageKey]);

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(i); }, []);

  const me = teams.find((t) => t.id === teamId);
  // removed by host
  const seenMe = useRef(false);
  useEffect(() => {
    if (me) seenMe.current = true;
    else if (seenMe.current && teamId && teams.length >= 0) {
      seenMe.current = false;
      localStorage.removeItem(storageKey);
      setToken(null); setTeamId(null); setKicked(true);
    }
  }, [me, teamId, teams, storageKey]);

  const scores = useMemo(() => scoresFor(teams, brakes, pointGuesses), [teams, brakes, pointGuesses]);
  const myScore = scores.find((s) => s.team.id === teamId)?.score ?? 0;

  if (missing) return <Shell><Notice title="Rummet finns inte" body={`Koden ${code} hittades inte. Kontrollera koden på storskärmen.`} action={<Link to="/" className="underline">Till start</Link>} /></Shell>;
  if (!room || !ready) return <Shell><p className="text-center text-muted-foreground">Ansluter…</p></Shell>;
  if (!canJoinGame(room)) return <Shell><Notice title="Spelet förbereds" body="Väntar på att värden öppnar väntrummet…" /></Shell>;

  if (!token || !teamId) {
    return (
      <Shell>
        <JoinForm code={code} kicked={kicked} onJoined={(t, id) => { localStorage.setItem(storageKey, t); setToken(t); setTeamId(id); setKicked(false); }} />
      </Shell>
    );
  }
  if (!me) return <Shell><p className="text-center text-muted-foreground">Ansluter…</p></Shell>;

  const myBrake = brakes.find((b) => b.team_id === me.id && b.trip_index === room.trip_index);
  const paused = room.paused_remaining_ms != null;
  const remaining = paused ? (room.paused_remaining_ms ?? 0) : room.clue_ends_at ? Math.max(0, new Date(room.clue_ends_at).getTime() - now) : 0;
  const frac = Math.min(1, remaining / (room.clue_seconds * 1000));
  const tripTotal = room.trip_order.length || room.trip_count;

  return (
    <Shell team={me} score={myScore} code={code} sub={room.phase === "lobby" ? "Lobby" : `Runda ${room.trip_index + 1} av ${tripTotal}`}>
      {room.phase === "lobby" && (
        <div className="text-center animate-rise">
          <div className="mx-auto grid size-28 place-items-center rounded-full text-5xl font-black text-background shadow-2xl" style={{ background: me.color }}>
            {me.name.slice(0, 1).toUpperCase()}
          </div>
          <h1 className="mt-6 text-3xl font-black">Ni är med!</h1>
          <p className="mt-2 text-muted-foreground">Titta på storskärmen – spelet börjar snart.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {teams.map((t) => (
              <span key={t.id} className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold ${t.id === me.id ? "bg-foreground text-background" : "bg-secondary"}`}>
                <span className="size-2.5 rounded-full" style={{ background: t.color }} />{t.name}
              </span>
            ))}
          </div>
          <button onClick={() => { localStorage.removeItem(storageKey); setToken(null); setTeamId(null); }} className="mt-10 text-sm text-muted-foreground underline">
            Byt lagnamn
          </button>
        </div>
      )}

      {room.phase === "travel" && !myBrake && (
        <div className="relative flex flex-col items-center">
          <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Svara nu och få</p>
          <p key={room.clue_index} className="font-mono text-7xl font-black text-accent animate-rise">{POINTS[room.clue_index]}<span className="text-2xl"> p</span></p>
          <div className="mt-3 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-foreground/10">
            <div className="h-full rounded-full bg-accent transition-[width] duration-200 ease-linear" style={{ width: `${frac * 100}%` }} />
          </div>
          <ClueDots index={room.clue_index} />
          <BrakeHandle disabled={paused} onPull={async () => {
            const { error } = await supabase.rpc("brake", { p_token: token });
            if (error) { toast.error(errMsg(error)); return false; }
            navigator.vibrate?.([80, 40, 160]);
            return true;
          }} />
          {paused && (
            <div className="absolute inset-0 grid place-items-center rounded-3xl bg-background/80 backdrop-blur-sm">
              <p className="font-mono text-4xl font-black tracking-[0.4em] text-accent">Pausad</p>
            </div>
          )}
        </div>
      )}

      {room.phase === "travel" && myBrake && !myBrake.answered && (
        <AnswerForm points={myBrake.points} token={token} storeKey={`nb_ans_${token}_${room.trip_index}`} />
      )}

      {room.phase === "travel" && myBrake?.answered && (
        <Ticket team={me} points={myBrake.points} answer={answers[myBrake.id] ?? localStorage.getItem(`nb_ans_${token}_${room.trip_index}`) ?? undefined} tripLabel={`Runda ${room.trip_index + 1}`} />
      )}

      {room.phase === "arrival" && (
        <div className="text-center animate-rise">
          <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Vi har anlänt till</p>
          <h2 className="mt-1 text-4xl font-black">{trip?.destination ?? "…"}</h2>
          <div className="mt-8 rounded-3xl bg-card p-6">
            {!myBrake ? (
              <p className="text-2xl font-bold text-muted-foreground">Ni svarade inte den här rundan</p>
            ) : myBrake.correct ? (
              <p className="text-5xl font-black text-success">Rätt! +{myBrake.points}</p>
            ) : (
              <p className="text-2xl font-bold text-destructive">Tyvärr – ni svarade {answers[myBrake.id] ? `"${answers[myBrake.id]}"` : "inget"}</p>
            )}
          </div>
        </div>
      )}

      {(room.phase === "point" || room.phase === "point_reveal") && (
        <QuizPointPlay room={room} token={token} now={now} guess={pointGuesses.find((g) => g.team_id === me.id && g.trip_index === room.trip_index)} />
      )}

      {(room.phase === "scores" || room.phase === "final") && (
        <div className="animate-rise">
          {room.phase === "final" && <p className="text-center text-sm uppercase tracking-[0.3em] text-muted-foreground">Slutresultat</p>}
          <h2 className="text-center text-4xl font-black">
            Plats {scores.findIndex((s) => s.team.id === me.id) + 1} av {scores.length}
          </h2>
          {room.phase === "final" && scores[0] && <p className="mt-1 text-center text-lg font-bold text-gold">{scores[0].team.name} vinner!</p>}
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

function Shell({ children, team, score, code, sub }: { children: React.ReactNode; team?: Team; score?: number; code?: string; sub?: string }) {
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      {team ? (
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-4 py-3" style={{ boxShadow: `inset 0 3px 0 ${team.color}` }}>
          <div className="flex min-w-0 items-center gap-2">
            <span className="size-3 shrink-0 rounded-full" style={{ background: team.color }} />
            <div className="min-w-0">
              <p className="truncate font-black leading-tight">{team.name}</p>
              <p className="font-mono text-xs text-muted-foreground">{code} · {sub}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono text-2xl font-black leading-none">{score}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">poäng</p>
          </div>
        </header>
      ) : (
        <header className="px-4 py-4 text-center font-black tracking-tight">På Spåret</header>
      )}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-8">{children}</div>
    </main>
  );
}

function Notice({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return <div className="text-center"><h1 className="text-2xl font-black">{title}</h1><p className="mt-2 text-muted-foreground">{body}</p><div className="mt-4">{action}</div></div>;
}

function JoinForm({ code, kicked, onJoined }: { code: string; kicked: boolean; onJoined: (token: string, id: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="animate-rise" onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return;
      setBusy(true);
      const { data, error } = await supabase.rpc("join_room", { p_code: code, p_name: name });
      setBusy(false);
      if (error || !data) { toast.error(errMsg(error)); return; }
      const d = data as { token: string; team_id: string };
      onJoined(d.token, d.team_id);
    }}>
      {kicked && <p className="mb-4 rounded-xl bg-destructive/15 p-3 text-center text-sm">Ert lag togs bort av värden. Gå med igen nedan.</p>}
      <p className="text-center font-mono text-sm tracking-[0.3em] text-accent">RUM {code}</p>
      <h1 className="mt-1 text-center text-4xl font-black">Gå med</h1>
      <label htmlFor="team-name" className="mt-8 block text-sm font-bold text-muted-foreground">Lagnamn</label>
      <input id="team-name" value={name} onChange={(e) => setName(e.target.value.slice(0, 24))} autoFocus maxLength={24}
        placeholder="T.ex. Rälsrövarna"
        className="mt-2 w-full rounded-2xl border border-input bg-card px-4 py-4 text-xl font-bold outline-hidden focus:border-ring" />
      <button disabled={busy || !name.trim()} className="mt-4 w-full rounded-2xl bg-primary py-4 text-xl font-black text-primary-foreground disabled:opacity-50">
        {busy ? "Går med…" : "Gå med"}
      </button>
    </form>
  );
}

function ClueDots({ index }: { index: number }) {
  return (
    <div className="mt-4 flex gap-1.5" aria-label={`Ledtråd ${index + 1} av 5`}>
      {POINTS.map((p, i) => (
        <span key={p} className={`rounded-full px-2 py-0.5 font-mono text-xs font-bold ${i === index ? "bg-accent text-accent-foreground" : i < index ? "bg-foreground/10 text-muted-foreground line-through" : "bg-foreground/5 text-muted-foreground"}`}>{p}</span>
      ))}
    </div>
  );
}

const PULL = 150;
function BrakeHandle({ disabled, onPull }: { disabled: boolean; onPull: () => Promise<boolean> }) {
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = useRef(0);
  const drag = useRef<{ on: boolean; dy: number }>({ on: false, dy: 0 });

  const fire = async () => {
    if (busy || disabled) return;
    setBusy(true); setDy(PULL);
    const ok = await onPull();
    if (!ok) { setDy(0); setBusy(false); }
  };

  return (
    <div className="mt-8 flex flex-col items-center select-none">
      <div className="relative h-[250px] w-28 rounded-full bg-secondary/70 shadow-inner">
        <div className="absolute inset-x-0 top-6 mx-auto h-[190px] w-2 rounded-full bg-foreground/15" />
        <button
          type="button"
          aria-label="Dra för att svara"
          disabled={disabled || busy}
          onPointerDown={(e) => { if (disabled || busy) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = e.clientY; drag.current = { on: true, dy: 0 }; setDragging(true); }}
          onPointerMove={(e) => { if (!drag.current.on) return; const d = Math.max(0, Math.min(PULL, e.clientY - start.current)); drag.current.dy = d; setDy(d); }}
          onPointerUp={() => { if (!drag.current.on) return; const d = drag.current.dy; drag.current = { on: false, dy: 0 }; setDragging(false); if (d > PULL * 0.75) void fire(); else setDy(0); }}
          onPointerCancel={() => { drag.current = { on: false, dy: 0 }; setDragging(false); setDy(0); }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void fire(); } }}
          className="absolute top-2 left-1/2 flex h-[92px] w-24 touch-none flex-col items-center justify-center rounded-[28px] bg-primary text-primary-foreground shadow-[0_10px_30px_-6px_var(--primary)] disabled:opacity-60"
          style={{ transform: `translate(-50%, ${dy}px)`, transition: dragging ? "none" : "transform .35s cubic-bezier(.2,.9,.3,1.3)" }}
        >
          <span className="h-2 w-12 rounded-full bg-primary-foreground/80" />
          <span className="mt-2 text-xs font-black tracking-widest">DRA</span>
        </button>
      </div>
      <p className="mt-4 text-center text-lg font-black">{busy ? "Låser…" : "Dra nedåt för att svara"}</p>
      <p className="text-center text-sm text-muted-foreground">När ni tror att ni vet svaret</p>
    </div>
  );
}

function AnswerForm({ points, token, storeKey }: { points: number; token: string; storeKey: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form className="animate-rise" onSubmit={async (e) => {
      e.preventDefault();
      if (!text.trim()) return;
      setBusy(true);
      const { error } = await supabase.rpc("answer", { p_token: token, p_text: text.trim() });
      setBusy(false);
      if (error) toast.error(errMsg(error));
      else localStorage.setItem(storeKey, text.trim());
    }}>
      <div className="rounded-2xl bg-primary/15 p-4 text-center">
        <p className="text-sm font-bold uppercase tracking-widest text-primary">Ert svar!</p>
        <p className="text-2xl font-black">Låst på {points} poäng</p>
      </div>
      <label htmlFor="answer" className="mt-8 block text-2xl font-black">Vart är vi på väg?</label>
      <input id="answer" value={text} onChange={(e) => setText(e.target.value.slice(0, 60))} maxLength={60} autoFocus autoComplete="off"
        placeholder="Skriv ert svar"
        className="mt-3 w-full rounded-2xl border border-input bg-card px-4 py-4 text-2xl font-bold outline-hidden focus:border-ring" />
      <p className="mt-1 text-right font-mono text-xs text-muted-foreground">{text.length}/60</p>
      <button disabled={busy || !text.trim()} className="mt-3 w-full rounded-2xl bg-accent py-4 text-xl font-black text-accent-foreground disabled:opacity-50">
        {busy ? "Låser…" : "Lås svaret"}
      </button>
    </form>
  );
}

function Ticket({ team, points, answer, tripLabel }: { team: Team; points: number; answer: string | undefined; tripLabel: string }) {
  return (
    <div className="animate-rise">
      <div className="relative overflow-hidden rounded-3xl bg-ticket p-6 text-ticket-foreground shadow-2xl">
        <div className="flex items-center justify-between font-mono text-xs uppercase tracking-widest opacity-70">
          <span>Svar · {tripLabel}</span><span>{team.name}</span>
        </div>
        <div className="my-5 border-t-2 border-dashed border-ticket-foreground/25" />
        <p className="text-xs uppercase tracking-widest opacity-60">Ert svar</p>
        <p className="mt-1 break-words text-3xl font-black">{answer ?? "Låst"}</p>
        <p className="mt-4 font-mono text-sm">{points} POÄNG</p>
        <div className="absolute right-4 bottom-6 rounded-lg border-4 border-primary px-3 py-1 font-mono text-3xl font-black tracking-widest text-primary animate-stamp">LÅST</div>
      </div>
      <p className="mt-5 text-center text-muted-foreground">Ni låste på {points} poäng – de andra lagen spelar vidare</p>
    </div>
  );
}
