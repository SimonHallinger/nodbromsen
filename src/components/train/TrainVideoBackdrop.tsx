import { useEffect, useRef, useState } from "react";
import type { TrainVideoKey } from "@/lib/game/trainVideo";
import { TRAIN_VIDEOS } from "./trainVideos";

export function TrainVideoBackdrop({ paused, region = "norway" }: { paused: boolean; region?: TrainVideoKey }) {
  const video = useRef<HTMLVideoElement>(null);
  const [reducedMotion, setReducedMotion] = useState(true);
  const clip = TRAIN_VIDEOS[region];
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
  }, [paused, reducedMotion, clip.video]);
  return <>
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-background">
    <video key={clip.video} ref={video} src={clip.video} poster={clip.poster} muted loop playsInline preload="auto" data-testid="train-video" className="h-full w-full object-cover opacity-60" />
    <div className="absolute inset-0 bg-background/25" />
    </div>
    <a className="absolute bottom-2 right-14 z-10 rounded-sm bg-background/80 px-2 py-1 text-[10px] text-muted-foreground" href={clip.licenseUrl} target="_blank" rel="noreferrer" title={`Video: ${clip.credit} – beskuret och ljudlöst utdrag, ${clip.license}`}>
      Video: {clip.credit} · {clip.license} · redigerat
    </a>
  </>;
}
