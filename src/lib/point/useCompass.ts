import { useCallback, useEffect, useRef, useState } from "react";

type Status = "idle" | "on" | "denied" | "unsupported";
type IOSOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

/** Phone compass heading (0 = north, clockwise), smoothed. */
export function useCompass() {
  const [status, setStatus] = useState<Status>("idle");
  const [heading, setHeading] = useState<number | null>(null);
  const vec = useRef<{ x: number; y: number } | null>(null);
  const latest = useRef<number | null>(null);

  const onReading = useCallback((h: number) => {
    const r = (h * Math.PI) / 180;
    const v = vec.current ?? { x: Math.sin(r), y: Math.cos(r) };
    v.x = v.x * 0.8 + Math.sin(r) * 0.2;
    v.y = v.y * 0.8 + Math.cos(r) * 0.2;
    vec.current = v;
    const s = ((Math.atan2(v.x, v.y) * 180) / Math.PI + 360) % 360;
    latest.current = s;
    setHeading(s);
  }, []);

  useEffect(() => {
    if (status !== "on") return;
    let got = false;
    const abs = (e: DeviceOrientationEvent) => { if (e.alpha != null) { got = true; onReading((360 - e.alpha) % 360); } };
    const rel = (e: DeviceOrientationEvent) => {
      const wk = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof wk === "number") { got = true; onReading(wk); }
      else if (e.absolute && e.alpha != null) { got = true; onReading((360 - e.alpha) % 360); }
    };
    window.addEventListener("deviceorientationabsolute", abs as EventListener);
    window.addEventListener("deviceorientation", rel);
    const t = setTimeout(() => { if (!got) setStatus("unsupported"); }, 2500);
    return () => {
      clearTimeout(t);
      window.removeEventListener("deviceorientationabsolute", abs as EventListener);
      window.removeEventListener("deviceorientation", rel);
    };
  }, [status, onReading]);

  const enable = useCallback(async () => {
    if (typeof DeviceOrientationEvent === "undefined") { setStatus("unsupported"); return; }
    const D = DeviceOrientationEvent as IOSOrientation;
    if (typeof D.requestPermission === "function") {
      try { setStatus((await D.requestPermission()) === "granted" ? "on" : "denied"); } catch { setStatus("denied"); }
    } else setStatus("on");
  }, []);

  return { status, heading, latest, enable };
}
