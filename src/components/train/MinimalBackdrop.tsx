import type { TrainProps } from "./TrainWindow";

/** Calm, image-free backdrop: neutral gradient with a thin moving track line. */
export function MinimalBackdrop({ mode, paused }: Pick<TrainProps, "mode" | "paused">) {
  const moving = (mode === "travel" || mode === "idle" || mode === "lobby") && !paused;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-background">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,var(--backdrop-glow),transparent_60%)]" />
      <div className="absolute inset-x-0 bottom-[22%] h-px bg-border" />
      <div
        className="absolute inset-x-0 bottom-[22%] h-px opacity-60 [background-image:linear-gradient(90deg,var(--accent)_0_40px,transparent_40px_100%)] [background-size:160px_1px]"
        style={{ animation: "nb-track 2.4s linear infinite", animationPlayState: moving ? "running" : "paused" }}
      />
    </div>
  );
}
