import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { TrainVideoBackdrop } from "@/components/train/TrainVideoBackdrop";
import { isTrainVideoKey, type TrainVideoKey } from "@/lib/game/trainVideo";
import { QuizPointStage } from "@/components/game/QuizPointStage";
import { Button } from "@/components/ui/button";
import { hasPendingAnswers } from "@/lib/game/progression";
import { useRoom } from "@/lib/game/useRoom";
import { MAX_TEAMS, POINTS, errMsg, lastBrake, scoresFor, type Team } from "@/lib/game/types";
import { unlockAudio } from "@/lib/game/sound";
import { playerOrigin } from "@/lib/game/publicUrl";
import { speak, stopSpeech } from "@/lib/game/speech";

type BrakeFx = { key: number; team: Team | undefined; points: number };

export function HostScreen({ code }: { code: string }) {
  const navigate = useNavigate();
  const { room, teams, brakes, trip, answers, missing, pointGuesses } = useRoom(code);
  const [secret, setSecret] = useState<string | null>(null);
  const [isHost, setIsHost] = useState<boolean | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [fx, setFx] = useState<BrakeFx | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    if (isHost && room && !room.joins_open) void navigate({ to: "/setup/$code", params: { code } });
  }, [isHost, room?.joins_open, code, navigate]);
  const seenSeq = useRef<number | null>(null);
  const firedFor = useRef<string>("");
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOrigin(playerOrigin(window.location));
    const s = localStorage.getItem(`nb_host_${code}`);
    setSecret(s);
    if (!s) { setIsHost(false); return; }
    void supabase.rpc("check_host", { p_code: code, p_secret: s }).then(({ data }) => setIsHost(Boolean(data)));
  }, [code]);

  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(i); }, []);

  const call = useCallback(async (p: PromiseLike<{ error: unknown }>) => {
    const { error } = await p;
    if (error) toast.error(errMsg(error));
  }, []);

  const phase = room?.phase ?? "lobby";
  const paused = room?.paused_remaining_ms != null;
  const tripBrakes = useMemo(() => brakes.filter((b) => b.trip_index === room?.trip_index), [brakes, room?.trip_index]);
  const scores = useMemo(() => scoresFor(teams, brakes, pointGuesses), [teams, brakes, pointGuesses]);
  const waitingForAnswers = hasPendingAnswers(brakes, room?.trip_index ?? 0);

  // brake effect
  const lb = lastBrake(room);
  useEffect(() => {
    if (!room) return;
    if (seenSeq.current === null) { seenSeq.current = lb.seq; return; }
    if (lb.seq > seenSeq.current) {
      seenSeq.current = lb.seq;
      setFx({ key: lb.seq, team: teams.find((t) => t.id === lb.team_id), points: lb.points ?? 0 });
    } else seenSeq.current = lb.seq;
  }, [lb.seq, room, teams, lb.team_id, lb.points]);
  // pick the train video for the video filmed nearest this round's city (host-only RPC; never exposes the city)
  const [region, setRegion] = useState<TrainVideoKey>("norway");
  const tripKey = room && room.phase !== "lobby" ? room.trip_index : null;
  useEffect(() => {
    if (!isHost || !secret || tripKey === null) return;
    let alive = true;
    void supabase.rpc("nb_trip_video", { p_code: code, p_secret: secret }).then(({ data }) => {
      if (alive) setRegion(isTrainVideoKey(data) ? data : "norway");
    });
    return () => { alive = false; };
  }, [isHost, secret, tripKey, code]);
  // read each new clue aloud (voice Daniel); stop when paused or leaving the clue
  const [voice, setVoice] = useState(true);
  const spokenFor = useRef("");
  const currentClue = phase === "travel" && trip ? trip.clues[trip.clues.length - 1] : null;
  useEffect(() => {
    if (!isHost || !secret || !voice || paused || !currentClue) { stopSpeech(); return; }
    const key = `${room?.trip_index}:${room?.clue_index}:${currentClue}`;
    if (spokenFor.current === key) return;
    spokenFor.current = key;
    const pts = POINTS[room?.clue_index ?? 0];
    speak(code, secret, pts ? `${pts} poäng: ${currentClue}` : currentClue).catch((e) => console.warn("Uppläsning", e));
  }, [isHost, secret, voice, paused, currentClue, room?.trip_index, room?.clue_index, code]);
  useEffect(() => () => stopSpeech(), []);
  useEffect(() => { if (!fx) return; const t = setTimeout(() => setFx(null), 3300); return () => clearTimeout(t); }, [fx]);

  // clock driver
  useEffect(() => {
    if (waitingForAnswers) { firedFor.current = ""; return; }
    if (!isHost || !secret || !room || room.phase !== "travel" || paused || !room.clue_ends_at) return;
    const key = `${room.trip_index}:${room.clue_index}:${room.clue_ends_at}:${lb.seq}`;
    if (firedFor.current === key) return;
    if (now >= new Date(room.clue_ends_at).getTime()) {
      firedFor.current = key;
      void call(supabase.rpc("next_clue", { p_secret: secret, p_from: room.clue_index }));
    }
  }, [now, isHost, secret, room, paused, call, waitingForAnswers, lb.seq]);

  // all answered -> arrive after 3s
  const allAnswered = phase === "travel" && teams.length > 0 && teams.every((t) => tripBrakes.some((b) => b.team_id === t.id && b.answered));
  useEffect(() => {
    if (!allAnswered || !secret || paused) return;
    const t = setTimeout(() => void call(supabase.rpc("arrive", { p_secret: secret })), 3000);
    return () => clearTimeout(t);
  }, [allAnswered, secret, paused, call]);

  // pointing round: reveal when time is up or every team has locked
  const pointLocked = phase === "point" && teams.length > 0 && teams.every((t) => pointGuesses.some((g) => g.team_id === t.id && g.trip_index === room?.trip_index));
  const pointFired = useRef("");
  useEffect(() => {
    if (!isHost || !secret || !room || room.phase !== "point" || !room.point_ends_at) return;
    const key = `${room.trip_index}:${room.point_ends_at}`;
    if (pointFired.current === key) return;
    if (pointLocked || now >= new Date(room.point_ends_at).getTime() + 800) {
      pointFired.current = key;
      setTimeout(() => void call(supabase.rpc("nb_point_reveal", { p_secret: secret })), pointLocked ? 1200 : 0);
    }
  }, [now, isHost, secret, room, pointLocked, call]);

  const nextStep = useCallback(() => {
    if (!secret || !room) return;
    unlockAudio();
    if (room.phase === "lobby") { if (teams.length) void call(supabase.rpc("start_game", { p_secret: secret })); }
    else if (room.phase === "travel" && !waitingForAnswers) void call(supabase.rpc("next_clue", { p_secret: secret, p_from: room.clue_index }));
    else if (room.phase === "arrival") void call(supabase.rpc("nb_point_start", { p_secret: secret }));
    else if (room.phase === "point") void call(supabase.rpc("nb_point_reveal", { p_secret: secret }));
    else if (room.phase === "point_reveal") void call(supabase.rpc("show_scores", { p_secret: secret }));
    else if (room.phase === "scores") void call(supabase.rpc("next_trip", { p_secret: secret }));
    else if (room.phase === "final") void call(supabase.rpc("new_game", { p_secret: secret }));
  }, [secret, room, teams.length, call, waitingForAnswers]);
  const togglePause = useCallback(() => {
    if (!secret || room?.phase !== "travel") return;
    void call(supabase.rpc(paused ? "resume_game" : "pause_game", { p_secret: secret }));
  }, [secret, room?.phase, paused, call]);
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };

  useEffect(() => {
    if (!isHost) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      if (e.code === "Space") { e.preventDefault(); togglePause(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); nextStep(); }
      else if (e.key === "f" || e.key === "F") fullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isHost, togglePause, nextStep]);

  const poke = () => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 3000);
  };

  if (missing) return <Center>Rummet <b className="font-mono">{code}</b> finns inte. <Link to="/" className="underline">Till start</Link></Center>;
  if (isHost === false) return <Center>Den här webbläsaren är inte värd för rum <b className="font-mono">{code}</b>. <Link to="/play/$code" params={{ code }} className="underline">Gå med som lag</Link></Center>;
  if (!room || isHost === null || !room.joins_open) return <Center>Laddar…</Center>;

  const trainMode = phase === "lobby" ? "lobby" : phase === "travel" ? "travel" : "arrival";
  const playUrl = `${origin}/play/${code}`;
  const tripTotal = room.trip_order.length || room.trip_count;
  const remaining = paused ? (room.paused_remaining_ms ?? 0) : room.clue_ends_at ? Math.max(0, new Date(room.clue_ends_at).getTime() - now) : 0;
  const frac = Math.min(1, remaining / (room.clue_seconds * 1000));

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-background" onMouseMove={poke}>
      <div className="@container relative aspect-video overflow-hidden" style={{ width: "min(100vw, 177.78vh)" }}>
        <TrainVideoBackdrop region={region} paused={paused || waitingForAnswers || trainMode !== "travel"} />
        <div key={fx?.key ?? "still"} className={`absolute inset-0 p-[4.5cqw] ${fx ? "animate-shake" : ""}`}>
          {phase !== "lobby" && (
            <div className="flex items-start justify-between gap-[2cqw]">
              <div className="glass rounded-full px-[1.6cqw] py-[0.6cqw] font-mono text-[1.2cqw] font-bold tracking-widest">
                RUNDA {room.trip_index + 1} / {tripTotal} · <span className="text-accent">{code}</span>
              </div>
              <div className="flex max-w-[60%] flex-wrap justify-end gap-[0.6cqw]">
                {teams.map((t) => {
                  const b = tripBrakes.find((x) => x.team_id === t.id);
                  const live = phase === "travel" && b;
                  return (
                    <div key={t.id} className={`flex items-center gap-[0.5cqw] rounded-full px-[1cqw] py-[0.4cqw] text-[1cqw] font-bold transition ${live ? "bg-primary text-primary-foreground" : "glass"}`}>
                      <span className="size-[0.8cqw] rounded-full" style={{ background: t.color }} />
                      {t.name}
                      {live && <span className="font-mono">{b.points} p</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {phase === "lobby" && (
            <Lobby code={code} url={playUrl} teams={teams} tripCount={room.trip_count} secs={room.clue_seconds}
              onRemove={(id) => secret && void call(supabase.rpc("remove_team", { p_secret: secret, p_team: id }))}
              onSettings={(t, s) => secret && void call(supabase.rpc("set_settings", { p_secret: secret, p_trips: t, p_seconds: s }))}
              onStart={nextStep} />
          )}

          {phase === "travel" && trip && (
            <div className="absolute inset-x-[8cqw] bottom-[7cqw]">
              <div className="glass rounded-[2cqw] p-[2.4cqw] shadow-2xl">
                <div className="space-y-[0.6cqw]">
                  {trip.clues.slice(0, -1).map((c, i) => (
                    <div key={i} className="flex gap-[1cqw] text-[1.3cqw] text-muted-foreground opacity-75">
                      <span className="w-[2.4cqw] shrink-0 text-right font-mono font-bold">{POINTS[i]}</span>
                      <span>{c}</span>
                    </div>
                  ))}
                </div>
                <div key={room.clue_index} className="mt-[1cqw] flex items-baseline gap-[1.4cqw] animate-rise">
                  <span className="font-mono text-[4.6cqw] font-black leading-none text-accent">{POINTS[room.clue_index]}</span>
                  <p className="text-[2.5cqw] font-extrabold leading-tight">{trip.clues[trip.clues.length - 1]}</p>
                </div>
                {paused && <p className="mt-[1cqw] font-mono text-[1.6cqw] font-black tracking-[0.4em] text-accent">PAUSAD</p>}
                {waitingForAnswers && <p role="status" className="mt-[1cqw] text-[1.4cqw] font-semibold text-accent">Väntar på låsta svar…</p>}
                <div className="mt-[1.4cqw] h-[0.35cqw] overflow-hidden rounded-full bg-foreground/10">
                  <div className="h-full rounded-full bg-accent transition-[width] duration-100 ease-linear" style={{ width: `${frac * 100}%` }} />
                </div>
              </div>
            </div>
          )}

          {(phase === "point" || phase === "point_reveal") && <QuizPointStage room={room} teams={teams} guesses={pointGuesses} now={now} />}

          {phase === "arrival" && trip && (
            <div className="absolute inset-x-[14cqw] top-[7cqw] animate-rise">
              <div className="glass rounded-[2cqw] p-[2.4cqw]">
                <p className="text-[1.4cqw] uppercase tracking-[0.3em] text-muted-foreground">Rätt svar</p>
                <h2 className="text-[5cqw] font-black leading-none">{trip.destination}</h2>
                <div className="mt-[1.6cqw] space-y-[0.5cqw]">
                  {teams.map((t) => {
                    const b = tripBrakes.find((x) => x.team_id === t.id);
                    return (
                      <button key={t.id} disabled={!b}
                        onClick={() => b && secret && void call(supabase.rpc("toggle_correct", { p_secret: secret, p_brake: b.id }))}
                        className="grid w-full grid-cols-[1.2cqw_14cqw_minmax(0,1fr)_6cqw_5cqw] items-center gap-[1cqw] rounded-[0.8cqw] bg-foreground/5 px-[1cqw] py-[0.6cqw] text-left text-[1.4cqw] transition hover:bg-foreground/10">
                        <span className="size-[1cqw] rounded-full" style={{ background: t.color }} />
                        <span className="truncate font-bold">{t.name}</span>
                        <span className="truncate text-muted-foreground">{b ? (answers[b.id] ?? "– inget svar –") : "Svarade inte"}</span>
                        <span className="font-mono text-muted-foreground">{b ? `${b.points} p` : ""}</span>
                        <span className={`text-right font-mono font-black ${b?.correct ? "text-success" : "text-destructive"}`}>{b ? (b.correct ? `+${b.points}` : "0") : ""}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {(phase === "scores" || phase === "final") && (
            <div className="absolute inset-x-[16cqw] top-[7cqw] animate-rise">
              <div className="glass rounded-[2cqw] p-[2.4cqw]">
                {phase === "final" ? (
                  <>
                    <p className="text-[1.4cqw] uppercase tracking-[0.3em] text-muted-foreground">Slutresultat</p>
                    <h2 className="text-[4.2cqw] font-black leading-none text-gold">{scores[0]?.team.name ?? "Ingen"} vinner!</h2>
                  </>
                ) : (
                  <h2 className="text-[3cqw] font-black">Poängställning</h2>
                )}
                <div className="mt-[1.6cqw] space-y-[0.7cqw]">
                  {scores.map((s, i) => {
                    const max = Math.max(1, scores[0]?.score ?? 1);
                    const win = phase === "final" && i === 0;
                    return (
                      <div key={s.team.id} className={`grid grid-cols-[2.4cqw_13cqw_minmax(0,1fr)_4cqw] items-center gap-[1cqw] rounded-[0.8cqw] px-[1cqw] py-[0.5cqw] text-[1.5cqw] ${win ? "ring-[0.25cqw] ring-gold bg-gold/10" : ""}`}>
                        <span className="font-mono text-muted-foreground">{i + 1}</span>
                        <span className="truncate font-bold">{s.team.name}</span>
                        <div className="h-[1.6cqw] rounded-full bg-foreground/5">
                          <div className="h-full rounded-full animate-grow" style={{ width: `${(s.score / max) * 100}%`, background: s.team.color, animationDelay: `${i * 90}ms` }} />
                        </div>
                        <span className="text-right font-mono font-black">{s.score}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {fx && (
          <>
            <div className="pointer-events-none absolute inset-0 animate-flash" style={{ background: "radial-gradient(circle at center, transparent 20%, color-mix(in oklab, var(--primary) 70%, transparent) 100%)" }} />
            <div className="pointer-events-none absolute top-1/2 left-1/2 animate-pop rounded-[2cqw] border border-primary/60 bg-primary/35 px-[4cqw] py-[2cqw] text-center shadow-2xl backdrop-blur-xl">
              <p className="text-[6cqw] font-black leading-none">Svar låst!</p>
              <p className="mt-[0.8cqw] text-[1.8cqw] font-bold">{fx.team?.name ?? "Ett lag"} låser på {fx.points} poäng</p>
            </div>
          </>
        )}

        {/* controls */}
        <div className={`absolute flex gap-[0.6cqw] rounded-full p-[0.5cqw] glass transition-opacity duration-500 ${phase === "travel" ? "right-[4.5cqw] bottom-[3cqw]" : "bottom-[3cqw] left-1/2 -translate-x-1/2"} ${phase === "travel" && !controlsVisible ? "opacity-0" : "opacity-100"} ${phase === "lobby" ? "hidden" : ""}`}>
          {phase === "travel" ? (
            <>
              <Ctl onClick={togglePause}>{paused ? "Fortsätt" : "Pausa"}</Ctl>
              <Ctl onClick={() => { if (voice) stopSpeech(); else spokenFor.current = ""; setVoice(!voice); }}>{voice ? "Uppläsning på" : "Uppläsning av"}</Ctl>
              <Ctl disabled={waitingForAnswers} onClick={nextStep}>Nästa ledtråd →</Ctl>
              <Ctl disabled={waitingForAnswers} onClick={() => secret && !waitingForAnswers && void call(supabase.rpc("arrive", { p_secret: secret }))}>Visa svaret</Ctl>
              <Ctl onClick={fullscreen}>Helskärm</Ctl>
            </>
          ) : (
            <>
              <button onClick={nextStep} className="rounded-full bg-primary px-[2cqw] py-[0.7cqw] text-[1.2cqw] font-extrabold text-primary-foreground">
                {phase === "arrival" ? (room.point_enabled ? "Pekrunda →" : "Poängställning →") : phase === "point" ? "Visa riktningen" : phase === "point_reveal" ? "Poängställning →" : phase === "scores" ? "Nästa runda →" : "Nytt spel"}
              </button>
              <Ctl onClick={fullscreen}>Helskärm</Ctl>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Ctl({ onClick, children, disabled = false }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return <Button variant="ghost" disabled={disabled} onClick={onClick} className="h-auto rounded-full px-[1.2cqw] py-[0.6cqw] text-[1cqw] font-bold transition hover:bg-foreground/10">{children}</Button>;
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center gap-1 bg-background p-6 text-center text-lg">{children}</div>;
}

function Lobby(props: {
  code: string; url: string; teams: Team[]; tripCount: number; secs: number;
  onRemove: (id: string) => void; onSettings: (t: number, s: number) => void; onStart: () => void;
}) {
  return (
    <div className="grid h-full grid-cols-[auto_minmax(0,1fr)] gap-[3cqw] pb-[6cqw]">
      <div className="glass flex flex-col items-center rounded-[2cqw] p-[2cqw]">
        <p className="text-[1.3cqw] uppercase tracking-[0.3em] text-muted-foreground">Skanna för att gå med</p>
        <div className="mt-[1.2cqw] rounded-[1.6cqw] bg-white p-[1.4cqw]">
          {props.url && <QRCodeSVG value={props.url} size={512} style={{ width: "19cqw", height: "19cqw" }} />}
        </div>
        <p className="mt-[1cqw] font-mono text-[1.1cqw] text-muted-foreground">{props.url.replace(/^https?:\/\//, "")}</p>
        <p className="mt-[0.8cqw] text-[1.1cqw] text-muted-foreground">Rumskod</p>
        <p className="font-mono text-[5cqw] font-black leading-none tracking-[0.2em] text-accent">{props.code}</p>
      </div>
      <div className="flex min-h-0 flex-col gap-[1.4cqw]">
        <div className="glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-[2cqw] p-[2cqw]">
          <h2 className="text-[2.2cqw] font-black">Lag <span className="text-muted-foreground">({props.teams.length}/{MAX_TEAMS})</span></h2>
          {props.teams.length === 0 && <p className="mt-[1cqw] text-[1.4cqw] text-muted-foreground">Väntar på lag…</p>}
          <ul className="mt-[1cqw] grid min-h-0 flex-1 grid-cols-2 content-start gap-[0.6cqw] overflow-y-auto pr-[0.4cqw]">
            {props.teams.map((t) => (
              <li key={t.id} className="group flex items-center gap-[0.8cqw] rounded-[0.8cqw] bg-foreground/5 px-[1cqw] py-[0.6cqw] text-[1.5cqw] font-bold animate-rise">
                <span className="size-[1cqw] shrink-0 rounded-full" style={{ background: t.color }} />
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                <button aria-label={`Ta bort ${t.name}`} onClick={() => props.onRemove(t.id)}
                  className="shrink-0 rounded-full px-[0.5cqw] text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:text-destructive focus:opacity-100">×</button>
              </li>
            ))}
          </ul>
        </div>
        <div className="glass flex flex-wrap items-center gap-[2cqw] rounded-[2cqw] p-[1.4cqw]">
          <p className="text-[1.3cqw] text-muted-foreground">{props.tripCount} {props.tripCount === 1 ? "runda" : "rundor"} · {props.secs} sekunder per ledtråd</p>
        </div>
        <button onClick={props.onStart} disabled={props.teams.length === 0}
          className="rounded-[1.6cqw] bg-primary py-[1.4cqw] text-[2.8cqw] font-black tracking-wide text-primary-foreground shadow-2xl transition hover:brightness-110 disabled:opacity-40">
          Starta spelet
        </button>
      </div>
    </div>
  );
}

function Segment({ label, options, value, onChange }: { label: string; options: number[]; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <p className="text-[1cqw] uppercase tracking-widest text-muted-foreground">{label}</p>
      <div className="mt-[0.4cqw] flex rounded-full bg-foreground/10 p-[0.3cqw]">
        {options.map((o) => (
          <button key={o} onClick={() => onChange(o)} aria-pressed={o === value}
            className={`rounded-full px-[1.3cqw] py-[0.4cqw] font-mono text-[1.3cqw] font-bold transition ${o === value ? "bg-foreground text-background" : "text-muted-foreground"}`}>{o}</button>
        ))}
      </div>
    </div>
  );
}
