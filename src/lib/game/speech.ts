// Plays ElevenLabs speech (voice Daniel) via /api/public/tts, cached per text.
const cache = new Map<string, Promise<string>>();
let current: HTMLAudioElement | null = null;

export function stopSpeech() {
  if (current) { current.pause(); current = null; }
}

export async function speak(code: string, secret: string, text: string) {
  stopSpeech();
  let p = cache.get(text);
  if (!p) {
    p = fetch("/api/public/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, secret, text }) })
      .then(async (r) => { if (!r.ok) throw new Error(`TTS ${r.status}`); return URL.createObjectURL(await r.blob()); });
    cache.set(text, p);
    p.catch(() => cache.delete(text));
  }
  const src = await p;
  const audio = new Audio(src);
  current = audio;
  await audio.play();
}
