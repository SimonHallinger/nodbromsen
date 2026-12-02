import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, Loader2, RefreshCw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { clueSchema, setupSchema } from "@/lib/game/setup";
import { CLUE_SECOND_OPTIONS, DEFAULT_CLUE_SECONDS, errMsg, POINTS } from "@/lib/game/types";

export function GameSetup({ code }: { code: string }) {
  const navigate = useNavigate();
  const [secret, setSecret] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [city, setCity] = useState("");
  const [clues, setClues] = useState<string[]>(["", "", "", "", ""]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [rounds, setRounds] = useState(5);
  const [seconds, setSeconds] = useState(DEFAULT_CLUE_SECONDS);
  type Round = { city: string; clues: string[]; lat?: number | null; lng?: number | null };
  const [list, setList] = useState<Round[]>([]);
  const [cur, setCur] = useState(0);
  const [home, setHome] = useState("Göteborg");
  const [places, setPlaces] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [received, setReceived] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const attempted = useRef("");
  const active = useRef(false);
  const cityRef = useRef(city);
  cityRef.current = city;

  useEffect(() => {
    let cancelled = false;
    const stored = localStorage.getItem(`nb_host_${code}`);
    if (!stored) { setReady(true); return; }
    setSecret(stored);
    void supabase.rpc("nb_get_setup", { p_secret: stored }).then(({ data, error }) => {
      if (cancelled) return;
      const parsed = setupSchema.safeParse(data);
      if (error || !parsed.success || parsed.data.code !== code) { setReady(true); return; }
      const setup = parsed.data;
      if (setup.joins_open || setup.phase !== "lobby") {
        void navigate({ to: "/host/$code", params: { code } });
        return;
      }
      const loaded: Round[] = [];
      for (const it of setup.round_list) loaded[it.index] = { city: it.city, clues: it.clues, lat: it.lat ?? null, lng: it.lng ?? null };
      const first = loaded[0] ?? { city: "", clues: ["", "", "", "", ""] };
      setAllowed(true); setList(loaded); setCity(first.city); setClues(first.clues); setHome(setup.origin);
      setRounds(setup.rounds); setSeconds(setup.seconds);
      attempted.current = first.city;
      setReady(true);
    });
    void supabase.rpc("nb_origin_cities").then(({ data }) => { if (!cancelled && data) setPlaces(data); });
    return () => { cancelled = true; };
  }, [code, navigate]);

  const generate = async (requestedCity: string) => {
    if (!secret || active.current || requestedCity.trim().length < 2) return;
    active.current = true;
    attempted.current = requestedCity;
    setGenerating(true); setReceived(false); setError("");
    try {
      const response = await fetch("/api/public/clue-suggestions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, secret, city: requestedCity.trim() }),
      });
      if (!response.ok || !response.body) throw new Error("Kunde inte skapa AI-förslag just nu");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let result: string[] | null = null;
      const consume = (line: string) => {
        const event: unknown = JSON.parse(line);
        if (!event || typeof event !== "object" || !("type" in event)) return;
        if (event.type === "progress") setReceived(true);
        if (event.type === "error") throw new Error("Kunde inte skapa AI-förslag. Du kan skriva egna ledtrådar eller försöka igen.");
        if (event.type === "result" && "clues" in event) result = clueSchema.parse(event.clues);
      };
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
        for (const line of lines) if (line.trim()) consume(line);
      }
      if (buffer.trim()) consume(buffer);
      if (!result) throw new Error("AI-förslagen blev inte klara. Försök igen.");
      if (cityRef.current === requestedCity) {
        const valid = clueSchema.parse(result);
        setSuggestions(valid);
        setClues((current) => current.map((text, i) => text.trim() ? text : valid[i] ?? ""));
        setSaved(false);
      }
    } catch (e) {
      if (cityRef.current === requestedCity) setError(errMsg(e));
    } finally {
      active.current = false; setGenerating(false);
    }
  };

  useEffect(() => {
    if (!ready || !allowed || generating || city.trim().length < 2 || attempted.current === city) return;
    const timer = setTimeout(() => { void generate(city); }, 1400);
    return () => clearTimeout(timer);
  }, [city, ready, allowed, generating, secret]);

  const allRounds = (): Round[] => Array.from({ length: rounds }, (_, i) =>
    i === cur ? { ...(list[i] ?? {}), city, clues } : list[i] ?? { city: "", clues: ["", "", "", "", ""] });
  const filled = (x: Round) => x.city.trim().length >= 2 && clueSchema.safeParse(x.clues).success;
  const snap = useRef<Round[]>([]);
  snap.current = allRounds();
  const curRef = useRef(cur); curRef.current = cur;
  const tried = useRef(new Set<number>());
  const [filling, setFilling] = useState<number | null>(null);
  const empty = (x: Round) => !x.city.trim() && x.clues.every((c) => !c.trim());

  const pickCity = async (exclude: string[], region?: string) => {
    const response = await fetch("/api/public/city-suggestion", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, secret, exclude, region }),
    });
    if (!response.ok) throw new Error("Kunde inte välja en stad just nu");
    const text = await response.text();
    for (const line of text.split("\n").reverse()) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as { type?: string; city?: string; clues?: unknown; lat?: number | null; lng?: number | null };
      if (event.type === "result" && event.city) return { city: event.city, clues: clueSchema.parse(event.clues), lat: event.lat ?? null, lng: event.lng ?? null };
      if (event.type === "error") break;
    }
    throw new Error("AI kunde inte välja en stad. Försök igen eller skriv en egen.");
  };

  const REGIONS = ["Europa", "Asien", "Nordamerika", "Sydamerika", "Afrika", "Oceanien", "Mellanöstern", "Norden"];
  const fillRounds = async (indices: number[], force: boolean) => {
    setFilling(indices.length ? indices.length : null); setError("");
    const taken = snap.current.filter((_, j) => !indices.includes(j)).map((x) => x.city.trim()).filter(Boolean);
    const results = new Map<number, Round>();
    const used = new Set(taken.map((x) => x.toLowerCase()));
    const offset = Math.floor(Math.random() * REGIONS.length);
    const apply = (i: number, round: Round) => {
      used.add(round.city.toLowerCase()); results.set(i, round);
      if (curRef.current === i) { attempted.current = round.city; setCity(round.city); setClues(round.clues); setSuggestions([]); }
      setList((prev) => { const next = [...prev]; next[i] = round; return next; });
    };
    const bank = await supabase.rpc("nb_bank_rounds", { p_secret: secret!, p_count: indices.length, p_exclude: [...taken, ...indices.map((i) => snap.current[i]?.city ?? "").filter(Boolean)] });
    const picked = Array.isArray(bank.data) ? (bank.data as Round[]) : [];
    const rest: number[] = [];
    indices.forEach((i, k) => {
      const round = picked[k];
      if (round && (force || empty(snap.current[i] ?? { city: "", clues: [] }))) apply(i, round);
      else if (!round) rest.push(i);
    });
    await Promise.allSettled(rest.map(async (i, k) => {
      try {
        const round = await pickCity(taken, rest.length > 1 ? REGIONS[(offset + k) % REGIONS.length] : undefined);
        if (used.has(round.city.toLowerCase())) return;
        if (!force && !empty(snap.current[i] ?? { city: "", clues: [] })) return;
        apply(i, round);
      } catch (e) {
        if (curRef.current === i) setError(errMsg(e));
      }
    }));
    if (results.size) {
      const data = snap.current.map((x, j) => results.get(j) ?? x);
      await supabase.rpc("nb_save_setup_rounds", {
        p_secret: secret!, p_rounds_data: data.map((x) => ({ city: x.city.trim(), clues: x.clues.map((c) => c.trim()), lat: x.lat ?? null, lng: x.lng ?? null })),
        p_rounds: data.length, p_seconds: seconds, p_open: false,
      });
    }
    setFilling(null);
  };

  const newCity = (i: number) => { void fillRounds([i], true); };

  useEffect(() => {
    if (!ready || !allowed || !secret || filling !== null || generating) return;
    const todo = snap.current.map((x, j) => (empty(x) && !tried.current.has(j) ? j : -1)).filter((j) => j >= 0);
    if (!todo.length) return;
    todo.forEach((j) => tried.current.add(j));
    void fillRounds(todo, false);
  }, [ready, allowed, secret, filling, generating, rounds]);

  const switchRound = (i: number) => {
    if (generating || i === cur) return;
    const next = allRounds(); setList(next); setCur(i);
    const t = next[i] ?? { city: "", clues: ["", "", "", "", ""] };
    setCity(t.city); setClues(t.clues); setSuggestions([]); setError(""); attempted.current = t.city;
  };

  const save = async (open: boolean) => {
    if (!secret) return;
    const data = allRounds();
    if (open && !data.some(filled)) { setError("Ange minst en stad med alla fem ledtrådar."); return; }
    setSaving(true); setError("");
    const where = await supabase.rpc("nb_set_origin", { p_secret: secret, p_name: home.trim(), p_enabled: true });
    if (where.error) { setSaving(false); setError(errMsg(where.error)); return; }
    const { error } = await supabase.rpc("nb_save_setup_rounds", {
      p_secret: secret, p_rounds_data: data.map((x) => ({ city: x.city.trim(), clues: x.clues.map((c) => c.trim()), lat: x.lat ?? null, lng: x.lng ?? null })),
      p_rounds: rounds, p_seconds: seconds, p_open: open,
    });
    setSaving(false);
    if (error) { setError(errMsg(error)); return; }
    setSaved(true);
    if (open) void navigate({ to: "/host/$code", params: { code } });
    else toast.success("Inställningarna är sparade");
  };

  if (!ready) return <main className="grid min-h-dvh place-items-center bg-background text-muted-foreground">Laddar…</main>;
  if (!allowed) return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6"><h1 className="text-xl font-semibold">Bara värden kan förbereda spelet</h1><Link to="/" className="text-accent underline">Till start</Link></main>;

  return (
    <main className="min-h-dvh bg-background px-5 pb-24 pt-8 text-foreground sm:px-8 sm:pt-12">
      <div className="mx-auto max-w-3xl">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
          <div><p className="text-sm font-medium text-accent">På Spåret</p><h1 className="mt-1 text-3xl font-bold">Förbered spelet</h1></div>
          <span className="flex items-center gap-2 text-sm text-muted-foreground"><span className="size-2 rounded-full bg-gold" />Väntrummet stängt</span>
        </header>
        <section className="grid gap-6 border-b border-border py-7 sm:grid-cols-2">
          <div><label htmlFor="setup-rounds" className="mb-2 block text-sm font-semibold">Antal rundor</label>
            <select id="setup-rounds" className="h-11 w-full rounded-lg border border-input bg-card px-3" value={rounds} onChange={(e) => { const n = Number(e.target.value); if (cur >= n) switchRound(0); setRounds(n); setSaved(false); }}>
              {[1, 3, 5, 8, 12].map((n) => <option key={n} value={n}>{n} {n === 1 ? "runda" : "rundor"}</option>)}
            </select>
          </div>
          <div><label htmlFor="setup-seconds" className="mb-2 block text-sm font-semibold">Sekunder per ledtråd</label>
            <select id="setup-seconds" className="h-11 w-full rounded-lg border border-input bg-card px-3" value={seconds} onChange={(e) => { setSeconds(Number(e.target.value)); setSaved(false); }}>
              {CLUE_SECOND_OPTIONS.map((n) => <option key={n} value={n}>{n} sekunder</option>)}
            </select>
          </div>
        </section>
        <section className="grid gap-4 border-b border-border py-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="min-w-0"><label htmlFor="setup-origin" className="mb-2 block text-sm font-semibold">Var är ni?</label>
            <input id="setup-origin" list="setup-origin-list" value={home} maxLength={60} className="h-11 w-full rounded-lg border border-input bg-card px-3" onChange={(e) => { setHome(e.target.value); setSaved(false); }} />
            <datalist id="setup-origin-list">{places.map((p) => <option key={p} value={p} />)}</datalist>
            <p className="mt-1 text-xs text-muted-foreground">Första pekrundan pekar härifrån, sedan från förra rundans stad.</p>
          </div>
        </section>
        <section className="py-7">
          {rounds > 1 && <div role="tablist" aria-label="Rundor" className="mb-5 flex flex-wrap gap-2">
            {allRounds().map((x, i) => <button key={i} role="tab" aria-selected={i === cur} disabled={generating} onClick={() => switchRound(i)} className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${i === cur ? "border-accent bg-accent text-accent-foreground" : "border-border bg-card"}`}>Runda {i + 1}{filled(x) && <Check className="size-3.5" />}</button>)}
          </div>}
          <label htmlFor="setup-city" className="block text-lg font-semibold">{rounds === 1 ? "Stad" : `Stad för runda ${cur + 1}`}</label>
          {rounds > 1 && <p className="mt-1 text-sm text-muted-foreground">Rundor du lämnar tomma får en slumpad stad från frågebanken.</p>}
          <input id="setup-city" value={city} maxLength={100} placeholder="Till exempel Göteborg" className="mt-3 h-12 w-full rounded-lg border border-input bg-card px-4 text-lg outline-hidden focus:ring-2 focus:ring-ring" onChange={(e) => { setCity(e.target.value); setList((prev) => { const next = [...prev]; if (next[cur]) next[cur] = { ...next[cur], lat: null, lng: null }; return next; }); setSuggestions([]); setSaved(false); setError(""); }} />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Ledtrådar</h2>
            <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={generating || filling !== null} onClick={() => newCity(cur)}><Sparkles />Ny stad</Button>
            <Button variant="outline" disabled={generating || filling !== null || city.trim().length < 2} onClick={() => void generate(city)}>
              {generating ? <Loader2 className="animate-spin" /> : <RefreshCw />} {generating ? "Skapar förslag…" : "Nya AI-förslag"}
            </Button>
            </div>
          </div>
          {filling !== null && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin text-accent" />Väljer {filling === 1 ? "stad" : "städer"} och ledtrådar…</p>}
          {generating && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Sparkles className="size-4 text-accent" />{received ? "Förslagen tar form…" : "AI förbereder ledtrådar…"}</p>}
          <div className="mt-5 space-y-5">
            {POINTS.map((points, i) => (
              <div key={points} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3">
                <label htmlFor={`clue-${points}`} className="pt-3 font-mono text-xl font-bold text-accent">{points}<span className="block text-xs font-normal text-muted-foreground">poäng</span></label>
                <div className="min-w-0">
                  <textarea id={`clue-${points}`} aria-label={`Ledtråd för ${points} poäng`} rows={3} maxLength={600} value={clues[i] ?? ""} placeholder={i === 0 ? "Den svåraste ledtråden" : i === 4 ? "Den tydligaste ledtråden" : "Ledtråd"} className="w-full resize-y rounded-lg border border-input bg-card px-4 py-3 leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" onChange={(e) => { const value = e.target.value; setClues((current) => current.map((text, index) => index === i ? value : text)); setSaved(false); }} />
                  {suggestions[i] && suggestions[i] !== clues[i] && <div className="mt-2 flex items-start gap-2 text-sm text-muted-foreground"><Sparkles className="mt-0.5 size-4 shrink-0 text-accent" /><p className="min-w-0 flex-1">{suggestions[i]}</p><Button variant="ghost" size="icon" aria-label={`Använd AI-förslag för ${points} poäng`} title="Använd förslag" onClick={() => { setClues((current) => current.map((text, index) => index === i ? suggestions[i] ?? text : text)); setSaved(false); }}><Check /></Button></div>}
                </div>
              </div>
            ))}
          </div>
          {error && <p role="alert" className="mt-5 text-sm text-destructive">{error}</p>}
        </section>
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-6">
          <Button variant="outline" disabled={saving || generating} onClick={() => void save(false)}><Save />{saved ? "Sparat" : "Spara"}</Button>
          <Button disabled={saving || generating || filling !== null || !allRounds().some(filled)} onClick={() => void save(true)}>{saving ? <Loader2 className="animate-spin" /> : <ArrowRight />}Öppna väntrummet</Button>
        </footer>
      </div>
    </main>
  );
}