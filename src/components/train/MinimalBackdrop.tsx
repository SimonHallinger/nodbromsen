import type { TrainProps } from "./TrainWindow";

/** Calm, image-free backdrop: neutral gradient . */
export function MinimalBackdrop(_props: Pick<TrainProps, "mode" | "paused">) {
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-background">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,var(--backdrop-glow),transparent_60%)]" />
    </div>
  );
}
