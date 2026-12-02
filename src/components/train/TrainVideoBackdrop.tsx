import { useEffect, useRef, useState } from "react";
import trainVideo from "@/assets/train-cab-norway.mp4.asset.json";
import trainPoster from "@/assets/train-cab-norway.jpg.asset.json";

export function TrainVideoBackdrop({ paused }: { paused: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!video.current) return;
    if (paused || reducedMotion) video.current.pause();
    else void video.current.play().catch(() => {});
  }, [paused, reducedMotion]);
  return <>
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-background">
    <video ref={video} src={trainVideo.url} poster={trainPoster.url} muted loop playsInline preload="auto" className="h-full w-full object-cover opacity-60" />
    <div className="absolute inset-0 bg-background/25" />
    </div>
    <a className="absolute bottom-2 right-14 z-10 rounded-sm bg-background/80 px-2 py-1 text-[10px] text-muted-foreground" href="https://creativecommons.org/licenses/by-sa/3.0/no/" target="_blank" rel="noreferrer" title="Bergensbanen, NRK – beskuret och ljudlöst utdrag, CC BY-SA 3.0 NO">
      Bergensbanen · NRK · CC BY-SA 3.0 NO · redigerat
    </a>
  </>;
}