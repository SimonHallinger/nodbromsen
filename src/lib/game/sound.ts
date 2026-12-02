let ctx: AudioContext | null = null;
export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
}
export function playSqueal() {
  unlockAudio();
  if (!ctx) return;
  const t = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.18, t + 0.08);
  out.gain.setValueAtTime(0.18, t + 1.4);
  out.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
  out.connect(ctx.destination);
  [2900, 3420, 4100].forEach((f, i) => {
    const o = ctx!.createOscillator();
    o.type = i === 0 ? "sawtooth" : "triangle";
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * 0.86, t + 2.4);
    const lfo = ctx!.createOscillator();
    const lg = ctx!.createGain();
    lfo.frequency.value = 9 + i * 4; lg.gain.value = 60;
    lfo.connect(lg).connect(o.frequency);
    const g = ctx!.createGain(); g.gain.value = i === 0 ? 0.25 : 0.4;
    o.connect(g).connect(out);
    o.start(t); lfo.start(t); o.stop(t + 2.7); lfo.stop(t + 2.7);
  });
  const len = ctx.sampleRate * 2.6;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const n = ctx.createBufferSource(); n.buffer = buf;
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 3200; bp.Q.value = 4;
  const ng = ctx.createGain(); ng.gain.value = 0.5;
  n.connect(bp).connect(ng).connect(out); n.start(t);
}
