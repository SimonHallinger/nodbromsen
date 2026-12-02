import { Component, type ReactNode } from "react";

/** True when the browser can create a WebGL context (hardware acceleration on). */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") ?? c.getContext("webgl");
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Shown instead of the 3D globe when WebGL is unavailable or the renderer crashes. */
export function GlobeFallback() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="absolute right-[-10vh] top-1/2 aspect-square h-[110vh] -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_35%_35%,#2c6cb0,#123a6b_55%,#070b16_75%)] opacity-80" />
      <p className="absolute bottom-4 right-4 max-w-xs text-right text-xs text-muted-foreground">
        3D-globen kunde inte visas i den här webbläsaren. Slå på hårdvaruacceleration i webbläsarens inställningar och ladda om sidan.
      </p>
    </div>
  );
}

export class GlobeBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { console.warn("Globe failed", error); }
  override render() { return this.state.failed ? (this.props.fallback ?? <GlobeFallback />) : this.props.children; }
}
