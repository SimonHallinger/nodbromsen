// Plays ElevenLabs speech (voice Daniel) via /api/public/tts, cached per text.
const cache = new Map<string, Promise<string>>();
let current: HTMLAudioElement | null = null;
let playbackVersion = 0;

export function stopSpeech() {
  playbackVersion += 1;
  if (current) {
    current.pause();
    current = null;
  }
}

export async function speak(code: string, secret: string, text: string) {
  stopSpeech();
  const version = playbackVersion;
  let p = cache.get(text);
  if (!p) {
    p = fetch("/api/public/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, secret, text }) })
      .then(async (r) => { if (!r.ok) throw new Error(`TTS ${r.status}`); return URL.createObjectURL(await r.blob()); });
    cache.set(text, p);
    p.catch(() => cache.delete(text));
  }
  const src = await p;
  // A paused or superseded request must not start playing when its download finishes.
  if (version !== playbackVersion) return;
  const audio = new Audio(src);
  current = audio;
  audio.addEventListener("ended", () => { if (current === audio) current = null; }, { once: true });
  try {
    await audio.play();
  } catch (error) {
    if (current === audio) current = null;
    if (version === playbackVersion) throw error;
  }
}
