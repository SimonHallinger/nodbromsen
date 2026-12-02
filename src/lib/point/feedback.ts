let audio: AudioContext | null = null;

/** Called only from user interaction; mobile browsers require an audio gesture. */
export function enablePointAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
  } catch { /* Sound is optional on unsupported devices. */ }
}

export function pointSound(kind: "lock" | "bullseye") {
  if (!audio || audio.state !== "running") return;
  const frequencies = kind === "lock" ? [440, 880, 1320] : [659.25, 830.61, 987.77, 1318.51];
  frequencies.forEach((frequency, i) => {
    if (!audio) return;
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    const start = audio.currentTime + i * 0.085;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.075, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
    oscillator.connect(gain); gain.connect(audio.destination);
    oscillator.start(start); oscillator.stop(start + 0.28);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  });
}

export function vibratePoint(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* iOS and some browsers do not support haptics. */ }
}