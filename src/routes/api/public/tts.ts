import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const DANIEL = "onwK4e9ZLuTAKqWW03F9";
const input = z.object({ code: z.string().min(1).max(12), secret: z.string().min(1).max(200), text: z.string().trim().min(1).max(600) });

export const Route = createFileRoute("/api/public/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Otillåtet anrop" }, { status: 403 });
        const parsed = input.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Ogiltig text" }, { status: 400 });
        const { code, secret, text } = parsed.data;
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
        const url = process.env["SUPABASE_URL"];
        const xi = process.env["ELEVENLABS_API_KEY"];
        if (!key || !url || !xi) return Response.json({ error: "Uppläsning är inte tillgänglig" }, { status: 503 });
        const client = createClient<Database>(url, key, {
          auth: { persistSession: false },
          global: { fetch: (i, init) => {
            const h = new Headers(init?.headers);
            if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
            h.set("apikey", key);
            return fetch(i, { ...init, headers: h });
          } },
        });
        const { data: isHost, error } = await client.rpc("check_host", { p_code: code, p_secret: secret });
        if (error || !isHost) return Response.json({ error: "Bara värden kan spela upp" }, { status: 403 });
        const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${DANIEL}?output_format=mp3_44100_128`, {
          method: "POST",
          headers: { "xi-api-key": xi, "Content-Type": "application/json" },
          body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.6, similarity_boost: 0.75, style: 0.3, use_speaker_boost: true } }),
        });
        if (!res.ok) {
          console.error(`ElevenLabs [${res.status}]: ${await res.text()}`);
          return Response.json({ error: `Uppläsningen misslyckades (${res.status})` }, { status: 502 });
        }
        return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
      },
    },
  },
});
