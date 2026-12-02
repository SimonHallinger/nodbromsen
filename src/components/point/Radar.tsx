import { useRef } from "react";

export function Radar({ heading, truth, manual = false, locked = false, onManual }: { heading: number | null; truth?: number; manual?: boolean; locked?: boolean; onManual?: (heading: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const point = (event: React.PointerEvent) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || !onManual) return;
    const angle = Math.atan2(event.clientX - rect.left - rect.width / 2, -(event.clientY - rect.top - rect.height / 2)) * 180 / Math.PI;
    onManual((angle + 360) % 360);
  };
  return (
    <div className="mt-5 flex flex-col items-center">
      <div ref={ref} role={manual ? "slider" : "img"} aria-label={truth == null ? "Din riktning" : "Din riktning och rätt riktning"}
        aria-valuemin={manual ? 0 : undefined} aria-valuemax={manual ? 359 : undefined} aria-valuenow={manual ? Math.round(heading ?? 0) % 360 : undefined}
        tabIndex={manual ? 0 : undefined}
        onKeyDown={manual ? (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); onManual?.(((heading ?? 0) + (e.key === "ArrowRight" ? 1 : -1) + 360) % 360); } } : undefined}
        onPointerDown={manual ? (e) => { e.currentTarget.setPointerCapture(e.pointerId); point(e); } : undefined}
        onPointerMove={manual ? (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e); } : undefined}
        className={`point-radar relative aspect-square w-60 max-w-full rounded-full border border-accent/50 ${manual ? "touch-none cursor-grab" : ""}`}>
        {!locked && truth == null && <div className="radar-sweep absolute inset-0 rounded-full" />}
        <svg viewBox="0 0 240 240" className="absolute inset-0 size-full text-accent" aria-hidden>
          {[40, 75, 105].map((r) => <circle key={r} cx="120" cy="120" r={r} fill="none" stroke="currentColor" opacity="0.22" />)}
          {Array.from({ length: 36 }, (_, i) => <path key={i} d={`M120 9 V${i % 3 === 0 ? 21 : 15}`} transform={`rotate(${i * 10} 120 120)`} stroke="currentColor" opacity="0.5" />)}
          <path d="M120 29V211M29 120H211" stroke="currentColor" opacity="0.15" />
          {truth != null && <g transform={`rotate(${truth} 120 120)`} className="text-gold"><path d="M120 30V120" stroke="currentColor" strokeWidth="3" strokeDasharray="5 4" /><path d="M112 38L120 27L128 38" fill="none" stroke="currentColor" strokeWidth="3" /></g>}
          <g transform={`rotate(${heading ?? 0} 120 120)`} className={truth == null && !locked ? "radar-needle" : ""}>
            <path d="M120 38L128 121L120 111L112 121Z" fill="currentColor" />
            <path d="M120 198L125 122L120 130L115 122Z" fill="currentColor" opacity="0.3" />
          </g>
          <circle cx="120" cy="120" r="5" fill="currentColor" />
        </svg>
        <span className="absolute top-5 left-1/2 -translate-x-1/2 font-mono text-xs font-bold text-accent">N</span>
        <span className="absolute right-6 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">Ö</span>
        <span className="absolute bottom-5 left-1/2 -translate-x-1/2 font-mono text-xs text-muted-foreground">S</span>
        <span className="absolute left-6 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground">V</span>
      </div>
      <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-accent">{heading == null ? "—" : `${heading.toFixed(1)}°`}</p>
      {truth != null && <div className="mt-2 flex gap-5 text-xs"><span className="text-accent">Din riktning</span><span className="text-gold">Rätt: {truth.toFixed(1)}°</span></div>}
    </div>
  );
}