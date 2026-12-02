import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { MinimalBackdrop } from "@/components/train/MinimalBackdrop";
import { errMsg } from "@/lib/game/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "På Spåret – frågesport för storskärmen" },
      { name: "description", content: "Skapa ett spel på storskärmen och gå med från mobilen. Gissa svaret med så få ledtrådar som möjligt." },
      { property: "og:title", content: "På Spåret – frågesport för storskärmen" },
      { property: "og:description", content: "Skapa ett spel på storskärmen och gå med från mobilen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const TITLE_WORDS = ["På", "Spåret"];

/** Startsidans titel: bokstäverna lutar lite och rätar på sig vid hovring. */
function TwistTitle() {
  return (
    <span aria-hidden="true" className="title-twist">
      {TITLE_WORDS.map((word, w) => {
        const offset = TITLE_WORDS.slice(0, w).reduce((s, x) => s + x.length, 0);
        return (
          <span key={word} className={w ? "text-accent" : "text-foreground"}>
            {word.split("").map((ch, j) => {
              const i = offset + j;
              const tilt = (i % 2 ? 1 : -1) * 3.5;
              return (
                <span
                  key={`${word}-${i}`}
                  className="title-twist__ch"
                  style={{ "--i": i, "--r": `${tilt}deg` } as CSSProperties}
                >
                  {ch}
                </span>
              );
            })}
            {w < TITLE_WORDS.length - 1 ? <span className="inline-block w-[0.3em]" /> : null}
          </span>
        );
      })}
    </span>
  );
}

function Index() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("create_room");
    setBusy(false);
    if (error || !data) { toast.error(errMsg(error)); return; }
    const d = data as { code: string; host_secret: string };
    localStorage.setItem(`nb_host_${d.code}`, d.host_secret);
    void navigate({ to: "/setup/$code", params: { code: d.code } });
  };

  const createPoint = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("pt_create_room");
    setBusy(false);
    if (error || !data) { toast.error(errMsg(error)); return; }
    const d = data as { code: string; host_secret: string };
    localStorage.setItem(`pt_host_${d.code}`, d.host_secret);
    void navigate({ to: "/peka/host/$code", params: { code: d.code } });
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-background">
      <MinimalBackdrop mode="idle" paused={false} />
      <div className="relative z-10 flex min-h-screen items-center justify-center p-6">
        <div className="glass w-full max-w-md rounded-3xl p-8 text-center shadow-2xl animate-rise">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-accent">Frågesport för storskärmen</p>
          <h1 className="mt-2 text-5xl font-black tracking-tight sm:text-6xl" aria-label="På Spåret">
            <TwistTitle />
          </h1>
          <button
            onClick={create}
            disabled={busy}
            className="mt-8 w-full rounded-2xl bg-primary px-6 py-4 text-xl font-extrabold text-primary-foreground shadow-lg transition hover:brightness-110 disabled:opacity-60"
          >
            {busy ? "Skapar…" : "Skapa spel"}
          </button>
          <button
            onClick={createPoint}
            disabled={busy}
            className="mt-3 w-full rounded-2xl bg-accent px-6 py-3 text-lg font-extrabold text-accent-foreground shadow-lg transition hover:brightness-110 disabled:opacity-60"
          >
            Nytt läge: Peka på staden
          </button>
          <form
            className="mt-6 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const c = code.trim().toUpperCase();
              if (c.length !== 4) return;
              void supabase.from("point_rooms").select("id").eq("code", c).maybeSingle().then(({ data }) => {
                if (data) void navigate({ to: "/peka/play/$code", params: { code: c } });
                else void navigate({ to: "/play/$code", params: { code: c } });
              });
            }}
          >
            <label htmlFor="join-code" className="sr-only">Gå med med kod</label>
            <input
              id="join-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 4))}
              placeholder="KOD"
              autoCapitalize="characters"
              className="min-w-0 flex-1 rounded-2xl border border-input bg-background/60 px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] uppercase outline-hidden focus:border-ring"
            />
            <button type="submit" disabled={code.length !== 4} className="shrink-0 rounded-2xl bg-secondary px-5 font-bold disabled:opacity-50">
              Gå med med kod
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
