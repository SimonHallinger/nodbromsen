import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePointRoom } from "@/lib/point/usePointRoom";
import { pointScores } from "@/lib/point/types";
import { playerOrigin } from "@/lib/game/publicUrl";
import { errMsg } from "@/lib/game/types";
import { GlobeBoundary, hasWebGL } from "./GlobeBoundary";
import { roundOrigin, isBullseye, arrivalTime } from "@/lib/point/journey";
import { enablePointAudio, pointSound } from "@/lib/point/feedback";
import { Button } from "@/components/ui/button";
import { Crosshair, Volume2, VolumeX } from "lucide-react";

const Globe = lazy(() => import("./Globe"));
const Globe2D = lazy(() => import("./Globe2D"));

export function PointHost({ code }: { code: string }) {
  const { room, teams, guesses, missing } = usePointRoom(code);
  const [secret, setSecret] = useState<string | null>(null);
  const [isHost, setIsHost] = useState<boolean | null>(null);
  const [origin, setOrigin] = useState("");
  const [arrived, setArrived] = useState(false);
  const [sound, setSound] = useState(true);
  const sounded = useRef("");
  const [now, setNow] = useState(() => Date.now());
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => { setWebgl(hasWebGL()); }, []);

  useEffect(() => {
    setOrigin(playerOrigin(window.location));
    const s = localStorage.getItem(`pt_host_${code}`);
    setSecret(s);
    if (!s) { setIsHost(false); return; }
    void supabase.rpc("pt_check_host", { p_code: code, p_secret: s }).then(({ data }) => setIsHost(Boolean(data)));
  }, [code]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(i); }, []);

  const call = async (fn: "pt_start" | "pt_reveal" | "pt_next" | "pt_new_game") => {
    if (!secret) return;
    if (sound) enablePointAudio();
    const { error } = await supabase.rpc(fn, { p_secret: secret });
    if (error) toast.error(errMsg(error));
  };

  const roundGuesses = useMemo(() => guesses.filter((g) => room && g.round_index === room.round_index), [guesses, room]);
  const scores = useMemo(() => pointScores(teams, guesses), [teams, guesses]);

  // host drives the clock: reveal when time is up (+1.5 s grace) or everyone has locked
  const revealing = useRef<string | null>(null);
  const endsAt = room?.round_ends_at ? new Date(room.round_ends_at).getTime() : 0;
  const allLocked = teams.length > 0 && roundGuesses.length >= teams.length;
  useEffect(() => {
    if (!isHost || !room || room.phase !== "round") return;
    const key = `${room.id}-${room.round_index}`;
    if (revealing.current === key) return;
    if (now > endsAt + 1500 || allLocked) { revealing.current = key; void call("pt_reveal"); }
  });

  useEffect(() => {
    setArrived(false);
    if (room?.phase !== "reveal") return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setArrived(true), reduced ? 0 : arrivalTime(roundGuesses.length) * 1000);
    return () => clearTimeout(timer);
  }, [room?.phase, room?.round_index, roundGuesses.length]);
  useEffect(() => {
    const key = room ? `${room.id}-${room.round_index}` : "";
    if (!arrived || !sound || sounded.current === key || !roundGuesses.some(g => isBullseye(g.error_deg))) return;
    sounded.current = key;
    pointSound("bullseye");
  }, [arrived, sound, room?.round_index, roundGuesses]);

  if (missing) return <Center><h1 className="text-3xl font-black">Rummet {code} finns inte</h1><Link to="/" className="mt-4 underline">Till start</Link></Center>;
  if (!room || isHost === null) return <Center><p className="text-muted-foreground">Laddar…</p></Center>;
  if (!isHost) return <Center><h1 className="text-3xl font-black">Det här är värdskärmen</h1><p className="mt-2 text-muted-foreground">Bara den som skapade spelet kan styra det.</p><Link to="/peka/play/$code" params={{ code }} className="mt-4 underline">Gå med som spelare</Link></Center>;

  const url = origin ? `${origin}/peka/play/${code}` : "";
  const remaining = Math.max(0, endsAt - now);
  const revealed = room.phase === "reveal";
  const start = roundOrigin(room);
  const target = (revealed || room.phase === "round") && room.city_lat != null && room.city_lng != null && room.city_name
    ? { name: room.city_name, lat: room.city_lat, lng: room.city_lng } : null;
  const arrows = target && revealed ? roundGuesses.filter((g) => g.heading != null).map((g) => {
    const t = teams.find((x) => x.id === g.team_id);
    return { id: g.id, color: t?.color ?? "#fff", label: `${t?.name ?? "?"} ${Math.round(g.error_deg ?? 0)}°`, heading: g.heading ?? 0 };
  }) : [];

  const flat = <Suspense fallback={null}><Globe2D origin={start} target={target} revealed={revealed} arrows={arrows} spin={room.phase !== "round"} /></Suspense>;

  return (
    <main className="point-host relative h-dvh overflow-hidden bg-space" data-reveal={revealed} data-phase={room.phase}>
      <Button variant="ghost" size="icon" className="h-auto absolute top-3 right-3 z-30 bg-background/70" aria-label={sound ? "Stäng av ljud" : "Slå på ljud"} title={sound ? "Stäng av ljud" : "Slå på ljud"}
        onClick={() => { if (!sound) enablePointAudio(); setSound(!sound); }}>{sound ? <Volume2 /> : <VolumeX />}</Button>
      {webgl === false ? flat : webgl && (
        <GlobeBoundary fallback={flat}>
          <Suspense fallback={null}>
            <Globe origin={start} target={target} revealed={revealed} arrows={arrows} spin={room.phase !== "round"} />
          </Suspense>
        </GlobeBoundary>
      )}

      {room.phase === "lobby" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-start p-[4vw]">
          <div className="glass pointer-events-auto w-full max-w-xl rounded-3xl p-8 shadow-2xl animate-rise">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">Peka på staden</p>
            <h1 className="mt-1 text-5xl font-black tracking-tight">Vart ligger det?</h1>
            <p className="mt-2 text-muted-foreground">Skanna koden och peka med mobilen mot staden som visas. Ju närmare, desto fler poäng.</p>
            <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-6">
              <div className="rounded-2xl bg-qr p-3">{url && <QRCodeSVG value={url} size={180} />}</div>
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">Rumskod</p>
                <p className="font-mono text-6xl font-black tracking-[0.2em] text-accent">{code}</p>
                <p className="mt-2 truncate font-mono text-sm text-muted-foreground">{url}</p>
              </div>
            </div>
            <p className="mt-6 text-sm font-bold uppercase tracking-widest text-muted-foreground">Med i spelet ({teams.length})</p>
            <div className="mt-2 flex min-h-10 flex-wrap gap-2">
              {teams.length === 0 && <p className="text-muted-foreground">Väntar på spelare…</p>}
              {teams.map((t) => (
                <span key={t.id} className="flex items-center gap-2 rounded-full bg-secondary py-1 pr-1 pl-3 text-sm font-bold">
                  <span className="size-2.5 rounded-full" style={{ background: t.color }} />{t.name}
                  <Button aria-label={`Ta bort ${t.name}`} onClick={() => secret && void supabase.rpc("pt_remove_team", { p_secret: secret, p_team: t.id })} className="grid size-6 place-items-center rounded-full hover:bg-foreground/10">×</Button>
                </span>
              ))}
            </div>
            <div className="mt-6 grid grid-cols-2 gap-4">
              <Choice label="Rundor" value={room.round_count} options={[5, 8, 12]} onPick={(v) => secret && void supabase.rpc("pt_settings", { p_secret: secret, p_rounds: v, p_seconds: room.round_seconds })} />
              <Choice label="Sekunder per runda" value={room.round_seconds} options={[10, 15, 20]} onPick={(v) => secret && void supabase.rpc("pt_settings", { p_secret: secret, p_rounds: room.round_count, p_seconds: v })} />
            </div>
            <Button onClick={() => void call("pt_start")} disabled={teams.length === 0} className="mt-6 w-full rounded-2xl bg-primary py-4 text-2xl font-black text-primary-foreground disabled:opacity-50">Starta</Button>
          </div>
        </div>
      )}

      {room.phase === "round" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-between p-3 md:p-6">
          <div className="w-full bg-background/85 px-4 py-4 text-center animate-rise">
            <p className="font-mono text-sm uppercase tracking-[0.3em] text-muted-foreground">Runda {room.round_index + 1} av {room.round_count} · Peka mot</p>
            <p className="mt-3 text-sm text-muted-foreground">Från {start.name} · {start.lat.toFixed(2)}°, {start.lng.toFixed(2)}°</p>
            <h1 key={room.city_name} className="mt-2 text-4xl md:text-6xl font-black leading-tight break-words">{room.city_name}</h1>
            <div className="mx-auto mt-3 h-2 w-64 max-w-full overflow-hidden rounded-full bg-foreground/10">
              <div className="h-full rounded-full bg-accent transition-[width] duration-200 ease-linear" style={{ width: `${Math.min(100, (remaining / (room.round_seconds * 1000)) * 100)}%` }} />
            </div>
            <p className="mt-2 font-mono text-3xl font-black text-accent">{Math.ceil(remaining / 1000)}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {teams.map((t) => {
              const locked = roundGuesses.some((g) => g.team_id === t.id);
              return (
                <span key={t.id} className={`flex items-center gap-2 rounded-full px-4 py-2 text-lg font-bold ${locked ? "bg-foreground text-background" : "glass"}`}>
                  <span className="size-3 rounded-full" style={{ background: t.color }} />{t.name}{locked && " ✓"}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {room.phase === "reveal" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-end md:items-stretch justify-end p-3 md:p-6">
          <div className="glass pointer-events-auto flex max-h-[45%] md:max-h-full w-full md:w-80 lg:w-96 flex-col rounded-lg p-4 md:p-6 animate-rise">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">Runda {room.round_index + 1} av {room.round_count}</p>
            <h2 className="text-2xl md:text-3xl font-black text-gold break-words">{room.city_name}</h2>
            <p className="mt-1 text-xs text-muted-foreground">Från {start.name}</p>
            {arrived && <div className="animate-rise mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 border-y border-border py-2" aria-label="Stadsfakta">
              <p className="font-mono text-xl font-bold text-gold">{Math.round(room.distance_km ?? 0).toLocaleString("sv-SE")} km</p>
              <p className="text-sm">{room.city_country}</p>
              <p className="col-span-2 text-xs text-muted-foreground">Fågelvägen från {start.name}</p>
            </div>}
            <ol className="mt-3 min-h-16 flex-1 space-y-2 overflow-auto px-1">
              {[...teams].map((t) => ({ t, g: roundGuesses.find((g) => g.team_id === t.id) }))
                .sort((a, b) => (b.g?.points ?? -1) - (a.g?.points ?? -1))
                .map(({ t, g }) => (
                  <li key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-1 py-2">
                    <span className="size-3 rounded-full" style={{ background: t.color }} />
                    <span className="min-w-0 truncate font-bold">{t.name}<span className="ml-2 font-mono text-sm text-muted-foreground">{g?.error_deg != null ? `${g.error_deg.toFixed(1)}° fel` : "pekade inte"}</span></span>
                    <span className="font-mono text-xl font-black">+{g?.points ?? 0}</span>
                    {arrived && isBullseye(g?.error_deg) && <span className="bullseye-award col-span-3 flex items-center gap-2 text-xs font-bold text-gold"><Crosshair className="size-4" /> BULLSEYE!</span>}
                  </li>
                ))}
            </ol>
            <p className="mt-4 hidden md:block text-xs font-bold uppercase tracking-widest text-muted-foreground">Totalt</p>
            <div className="mt-1 hidden md:block space-y-1">
              {scores.map((s) => (
                <div key={s.team.id} className="flex items-center gap-2 text-sm">
                  <span className="size-2 rounded-full" style={{ background: s.team.color }} />
                  <span className="min-w-0 flex-1 truncate">{s.team.name}</span><span className="font-mono font-bold">{s.score}</span>
                </div>
              ))}
            </div>
            <Button onClick={() => void call("pt_next")} className="mt-4 rounded-2xl bg-primary py-3 text-xl font-black text-primary-foreground">
              {room.round_index + 1 >= room.round_count ? "Slutställning" : "Nästa runda"}
            </Button>
          </div>
        </div>
      )}

      {room.phase === "final" && (
        <div className="absolute inset-0 grid place-items-center bg-background/40 p-6">
          <div className="glass w-full max-w-xl rounded-3xl border-2 border-gold p-8 text-center animate-rise">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">Slutställning</p>
            {scores[0] && <h1 className="mt-1 text-5xl font-black text-gold">{scores[0].team.name} vinner!</h1>}
            <ol className="mt-6 space-y-2 text-left">
              {scores.map((s, i) => (
                <li key={s.team.id} className="flex items-center gap-3 rounded-2xl bg-background/50 px-4 py-3">
                  <span className="w-6 font-mono opacity-60">{i + 1}</span>
                  <span className="size-3 rounded-full" style={{ background: s.team.color }} />
                  <span className="min-w-0 flex-1 truncate text-lg font-bold">{s.team.name}</span>
                  <span className="font-mono text-2xl font-black">{s.score}</span>
                </li>
              ))}
            </ol>
            <Button onClick={() => void call("pt_new_game")} className="mt-6 w-full rounded-2xl bg-primary py-4 text-xl font-black text-primary-foreground">Nytt spel</Button>
          </div>
        </div>
      )}
    </main>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-dvh flex-col items-center justify-center bg-background p-6 text-center">{children}</main>;
}

function Choice({ label, value, options, onPick }: { label: string; value: number; options: number[]; onPick: (v: number) => void }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      <div className="mt-1 flex gap-1">
        {options.map((o) => (
          <Button key={o} onClick={() => onPick(o)} className={`h-auto flex-1 rounded-lg py-2 font-mono font-bold ${o === value ? "bg-accent text-accent-foreground" : "bg-secondary"}`}>{o}</Button>
        ))}
      </div>
    </div>
  );
}
