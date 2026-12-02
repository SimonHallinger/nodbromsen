import { useEffect, useRef } from "react";

export type TrainMode = "lobby" | "travel" | "arrival" | "idle";
export type TrainProps = {
  mode: TrainMode;
  paused: boolean;
  brakeSeq: number;
  timeOfDay: number; // 0 dag, 1 gyllene, 2 gryning, 3 skymning, 4 natt
  station: string;
};

type RGB = [number, number, number];
type Palette = {
  skyTop: RGB; skyBot: RGB; sun: RGB; cloud: RGB; mountain: RGB; hill: RGB; forest: RGB;
  near: RGB; ground: RGB; fog: RGB; stars: number; lights: number; sunY: number;
};
const P: Palette[] = [
  { skyTop: [86, 150, 220], skyBot: [190, 222, 240], sun: [255, 250, 230], cloud: [255, 255, 255], mountain: [120, 150, 180], hill: [86, 128, 84], forest: [42, 82, 50], near: [30, 64, 36], ground: [96, 88, 74], fog: [200, 222, 236], stars: 0, lights: 0, sunY: 0.15 },
  { skyTop: [70, 96, 160], skyBot: [255, 190, 110], sun: [255, 214, 140], cloud: [255, 210, 170], mountain: [140, 110, 120], hill: [110, 104, 60], forest: [56, 62, 36], near: [38, 44, 26], ground: [104, 82, 60], fog: [255, 200, 150], stars: 0, lights: 0.2, sunY: 0.55 },
  { skyTop: [60, 80, 140], skyBot: [250, 196, 190], sun: [255, 230, 210], cloud: [240, 200, 210], mountain: [120, 118, 150], hill: [80, 100, 96], forest: [40, 60, 60], near: [28, 44, 44], ground: [86, 82, 84], fog: [230, 200, 210], stars: 0.15, lights: 0.3, sunY: 0.62 },
  { skyTop: [32, 34, 80], skyBot: [220, 110, 90], sun: [255, 150, 90], cloud: [170, 100, 120], mountain: [80, 64, 96], hill: [52, 48, 60], forest: [28, 30, 40], near: [18, 20, 28], ground: [56, 46, 50], fog: [190, 110, 110], stars: 0.35, lights: 0.8, sunY: 0.68 },
  { skyTop: [6, 10, 28], skyBot: [26, 40, 74], sun: [230, 236, 255], cloud: [50, 60, 90], mountain: [30, 38, 62], hill: [20, 28, 40], forest: [12, 18, 26], near: [8, 12, 18], ground: [26, 26, 32], fog: [40, 54, 88], stars: 1, lights: 1, sunY: 0.2 },
];
function lerpPal(a: Palette, b: Palette, t: number): Palette {
  const l = (x: RGB, y: RGB): RGB => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  const n = (x: number, y: number) => x + (y - x) * t;
  return { skyTop: l(a.skyTop, b.skyTop), skyBot: l(a.skyBot, b.skyBot), sun: l(a.sun, b.sun), cloud: l(a.cloud, b.cloud), mountain: l(a.mountain, b.mountain), hill: l(a.hill, b.hill), forest: l(a.forest, b.forest), near: l(a.near, b.near), ground: l(a.ground, b.ground), fog: l(a.fog, b.fog), stars: n(a.stars, b.stars), lights: n(a.lights, b.lights), sunY: n(a.sunY, b.sunY) };
}
const rgb = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (c: RGB, d: RGB, t: number): RGB => [c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t, c[2] + (d[2] - c[2]) * t];

function hash(n: number, s = 0) {
  const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function vnoise(x: number, s: number) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i, s) * (1 - u) + hash(i + 1, s) * u;
}
function fbm(x: number, s: number) {
  let v = 0, a = 0.5, f = 1;
  for (let o = 0; o < 4; o++) { v += a * vnoise(x * f, s + o * 17); f *= 2; a *= 0.5; }
  return v;
}

const CRUISE = 950;
const JOINT = 1150;

export function TrainWindow(props: TrainProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let x = 100000, v = 0;
    let brakeUntil = 0, lastSeq = propsRef.current.brakeSeq;
    let prevMode: TrainMode = propsRef.current.mode;
    let stationX = x + 0; // world x of the sign center (foreground units)
    let stationName = propsRef.current.station;
    let pal = P[propsRef.current.timeOfDay] ?? P[3]!;
    let palFrom = pal, palTo = pal, palT = 1, palIdx = propsRef.current.timeOfDay;
    let bump = 0, lastJoint = Math.floor(x / JOINT);
    let W = 0, H = 0, dpr = 1;
    let firstFrame = true;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    };
    resize();
    window.addEventListener("resize", resize);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      if (firstFrame) { stationX = x + W / 2; firstFrame = false; }

      // mode transitions
      if (p.mode !== prevMode) {
        if (p.mode === "arrival") { stationName = p.station; stationX = x + v / 0.5 + W / 2; }
        if (p.mode === "lobby") { stationName = p.station; stationX = x + W / 2; v = 0; }
        prevMode = p.mode;
      }
      if (p.mode === "arrival" && p.station && p.station !== stationName) stationName = p.station;
      if (p.brakeSeq !== lastSeq) { if (p.brakeSeq > lastSeq) brakeUntil = now + 3200; lastSeq = p.brakeSeq; }
      if (p.timeOfDay !== palIdx) { palFrom = pal; palTo = P[p.timeOfDay] ?? P[0]!; palT = 0; palIdx = p.timeOfDay; }
      if (palT < 1) { palT = Math.min(1, palT + dt / 3); pal = lerpPal(palFrom, palTo, palT); }

      // physics
      if (p.mode === "travel") {
        const braking = now < brakeUntil;
        const target = braking ? CRUISE * 0.1 : p.paused ? CRUISE * 0.25 : CRUISE;
        const tau = braking ? 0.45 : 2.4;
        v += (target - v) * (1 - Math.exp(-dt / tau));
      } else if (p.mode === "arrival") {
        v *= Math.exp(-0.5 * dt);
        if (v < 1) v = 0;
      } else if (p.mode === "lobby") {
        v = 0;
      } else {
        v += (CRUISE * 0.6 - v) * (1 - Math.exp(-dt / 2.4));
      }
      x += v * dt;
      const j = Math.floor(x / JOINT);
      if (j !== lastJoint) { bump = 2.6 * (v / CRUISE); lastJoint = j; }
      bump *= Math.exp(-dt * 14);
      const speed = v / CRUISE;

      draw(now / 1000, speed);
      raf = requestAnimationFrame(frame);
    };

    const draw = (t: number, speed: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sway = Math.sin(t * 2.1) * 1.6 * speed + Math.sin(t * 5.3) * 0.6 * speed;
      ctx.save();
      ctx.translate(0, sway - bump);
      ctx.scale(1.02, 1.02);
      ctx.translate(-W * 0.01, -H * 0.01);

      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.75);
      sky.addColorStop(0, rgb(pal.skyTop)); sky.addColorStop(1, rgb(pal.skyBot));
      ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, H + 40);
      // stars
      if (pal.stars > 0.01) {
        for (let i = 0; i < 180; i++) {
          const sx = hash(i, 3) * W, sy = hash(i, 4) * H * 0.5;
          const tw = 0.6 + 0.4 * Math.sin(t * (1 + hash(i, 5) * 3) + i);
          ctx.fillStyle = `rgba(255,255,255,${pal.stars * tw * (0.3 + hash(i, 6) * 0.7)})`;
          ctx.fillRect(sx, sy, 1.6, 1.6);
        }
      }
      // sun / moon
      const sunX = W * 0.72, sunY = H * pal.sunY;
      const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.35);
      glow.addColorStop(0, rgb(pal.sun, 0.55)); glow.addColorStop(1, rgb(pal.sun, 0));
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = rgb(pal.sun); ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.035, 0, Math.PI * 2); ctx.fill();

      // clouds 0.03
      {
        const off = x * 0.03, sp = 420;
        const s0 = Math.floor(off / sp) - 1;
        for (let i = s0; i < s0 + W / sp + 3; i++) {
          if (hash(i, 9) < 0.35) continue;
          const cx = i * sp - off + hash(i, 10) * 200, cy = H * (0.08 + hash(i, 11) * 0.22);
          const sc = 0.6 + hash(i, 12);
          ctx.fillStyle = rgb(pal.cloud, 0.55);
          for (let k = 0; k < 5; k++) {
            ctx.beginPath();
            ctx.ellipse(cx + (k - 2) * 34 * sc, cy + Math.abs(k - 2) * 6 * sc, 46 * sc * (1 - Math.abs(k - 2) * 0.18), 20 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // ridge helper
      const ridge = (f: number, base: number, amp: number, scale: number, seed: number, col: RGB, fogAmt: number) => {
        const off = x * f;
        ctx.fillStyle = rgb(mix(col, pal.fog, fogAmt));
        ctx.beginPath(); ctx.moveTo(-20, H + 20);
        for (let sx = -20; sx <= W + 20; sx += 6) ctx.lineTo(sx, H * base - fbm((sx + off) / scale, seed) * H * amp);
        ctx.lineTo(W + 20, H + 20); ctx.closePath(); ctx.fill();
        return (sx: number) => H * base - fbm((sx + off) / scale, seed) * H * amp;
      };
      ridge(0.035, 0.6, 0.32, 520, 1, pal.mountain, 0.45);
      const fogG = ctx.createLinearGradient(0, H * 0.35, 0, H * 0.62);
      fogG.addColorStop(0, rgb(pal.fog, 0)); fogG.addColorStop(1, rgb(pal.fog, 0.35));
      ctx.fillStyle = fogG; ctx.fillRect(0, H * 0.35, W, H * 0.3);

      const spruce = (sx: number, gy: number, h: number, col: RGB) => {
        ctx.fillStyle = rgb(col);
        ctx.beginPath();
        const w = h * 0.38;
        for (let k = 0; k < 3; k++) {
          const top = gy - h + k * h * 0.22, bot = gy - h * 0.55 + k * h * 0.22 + h * 0.15;
          ctx.moveTo(sx, top); ctx.lineTo(sx - w * (0.6 + k * 0.2), bot); ctx.lineTo(sx + w * (0.6 + k * 0.2), bot); ctx.closePath();
        }
        ctx.fill();
        ctx.fillRect(sx - h * 0.03, gy - h * 0.12, h * 0.06, h * 0.14);
      };
      const leafTree = (sx: number, gy: number, h: number, col: RGB) => {
        ctx.fillStyle = rgb(mix(col, [0, 0, 0], 0.3)); ctx.fillRect(sx - h * 0.04, gy - h * 0.5, h * 0.08, h * 0.5);
        ctx.fillStyle = rgb(mix(col, [90, 140, 60], 0.18 * (1 - pal.stars)));
        ctx.beginPath(); ctx.ellipse(sx, gy - h * 0.65, h * 0.32, h * 0.36, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(sx - h * 0.18, gy - h * 0.5, h * 0.2, h * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      };
      const cabin = (sx: number, gy: number, s: number, seed: number) => {
        const w = 60 * s, h = 34 * s;
        const red = mix([150, 30, 26], pal.near, 0.35 + pal.stars * 0.3);
        ctx.fillStyle = rgb(red); ctx.fillRect(sx - w / 2, gy - h, w, h);
        ctx.fillStyle = rgb(mix([40, 30, 30], pal.near, 0.3));
        ctx.beginPath(); ctx.moveTo(sx - w / 2 - 5 * s, gy - h); ctx.lineTo(sx, gy - h - 22 * s); ctx.lineTo(sx + w / 2 + 5 * s, gy - h); ctx.fill();
        ctx.fillStyle = rgb(mix([240, 240, 235], pal.near, 0.25 + pal.stars * 0.4));
        ctx.fillRect(sx - w / 2, gy - h, 3 * s, h); ctx.fillRect(sx + w / 2 - 3 * s, gy - h, 3 * s, h);
        const lit = pal.lights > 0.3 && hash(seed, 77) < 0.75;
        ctx.fillStyle = lit ? `rgba(255,205,110,${0.4 + pal.lights * 0.6})` : rgb(mix([60, 70, 80], pal.near, 0.3));
        ctx.fillRect(sx - w * 0.3, gy - h * 0.7, 9 * s, 9 * s); ctx.fillRect(sx + w * 0.12, gy - h * 0.7, 9 * s, 9 * s);
        if (lit) {
          const g = ctx.createRadialGradient(sx, gy - h * 0.6, 0, sx, gy - h * 0.6, 50 * s);
          g.addColorStop(0, `rgba(255,190,90,${0.25 * pal.lights})`); g.addColorStop(1, "rgba(255,190,90,0)");
          ctx.fillStyle = g; ctx.fillRect(sx - 50 * s, gy - h - 50 * s, 100 * s, 100 * s);
        }
      };
      const scatter = (f: number, sp: number, seed: number, fn: (sx: number, i: number) => void) => {
        const off = x * f;
        const s0 = Math.floor((off - 120) / sp);
        for (let i = s0; i < s0 + (W + 240) / sp + 2; i++) fn(i * sp - off + hash(i, seed) * sp * 0.8, i);
      };

      // hills 0.11
      const hillY = ridge(0.11, 0.66, 0.14, 300, 2, pal.hill, 0.25);
      scatter(0.11, 22, 21, (sx, i) => { if (hash(i, 22) < 0.45) spruce(sx, hillY(sx) + 4, 14 + hash(i, 23) * 10, mix(pal.forest, pal.fog, 0.3)); });
      // forest 0.28
      const forestY = ridge(0.28, 0.74, 0.08, 220, 3, pal.forest, 0.1);
      scatter(0.28, 16, 31, (sx, i) => { spruce(sx, forestY(sx) + 6, 30 + hash(i, 32) * 26, mix(pal.forest, [0, 0, 0], 0.15)); });
      scatter(0.28, 380, 33, (sx, i) => { if (hash(i, 34) < 0.35) cabin(sx, forestY(sx) + 10, 0.55, i); });
      // near 0.6
      const nearY = (sx: number) => H * 0.8 - fbm((sx + x * 0.6) / 400, 4) * H * 0.03;
      ctx.fillStyle = rgb(pal.near);
      ctx.beginPath(); ctx.moveTo(-20, H + 20);
      for (let sx = -20; sx <= W + 20; sx += 8) ctx.lineTo(sx, nearY(sx));
      ctx.lineTo(W + 20, H + 20); ctx.fill();
      scatter(0.6, 70, 41, (sx, i) => {
        const r = hash(i, 42);
        if (r < 0.4) spruce(sx, nearY(sx) + 8, 70 + hash(i, 43) * 60, mix(pal.near, [0, 0, 0], 0.1));
        else if (r < 0.72) leafTree(sx, nearY(sx) + 8, 70 + hash(i, 44) * 50, pal.near);
      });
      scatter(0.6, 900, 45, (sx, i) => { if (hash(i, 46) < 0.5) cabin(sx, nearY(sx) + 12, 1.2, i + 999); });

      // station platform + sign (factor 1)
      const st = stationX - x;
      if (st > -900 && st < W + 900) {
        const py = H * 0.86;
        ctx.fillStyle = rgb(mix([140, 142, 146], pal.near, 0.35)); ctx.fillRect(st - 760, py - 22, 1520, 40);
        ctx.fillStyle = rgb(mix([255, 210, 20], pal.near, 0.2)); ctx.fillRect(st - 760, py + 12, 1520, 5);
        ctx.fillStyle = rgb(mix([80, 84, 90], pal.near, 0.3));
        ctx.fillRect(st - 150, py - 210, 10, 190); ctx.fillRect(st + 140, py - 210, 10, 190);
        ctx.font = `800 ${Math.round(H * 0.05)}px Archivo, system-ui, sans-serif`;
        const tw = Math.max(260, ctx.measureText(stationName).width + 80);
        const sh = H * 0.1, sy = py - 210 - sh;
        ctx.fillStyle = "#ffffff"; roundRect(ctx, st - tw / 2 - 5, sy - 5, tw + 10, sh + 10, 10); ctx.fill();
        ctx.fillStyle = "#163a72"; roundRect(ctx, st - tw / 2, sy, tw, sh, 7); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(stationName, st, sy + sh / 2 + 2);
        if (pal.lights > 0.3) {
          const g = ctx.createRadialGradient(st, sy, 0, st, sy, 260);
          g.addColorStop(0, `rgba(255,240,200,${0.18 * pal.lights})`); g.addColorStop(1, "rgba(255,240,200,0)");
          ctx.fillStyle = g; ctx.fillRect(st - 260, sy - 260, 520, 520);
        }
      }

      // embankment 1.15
      const ey = H * 0.88;
      ctx.fillStyle = rgb(pal.ground); ctx.fillRect(-20, ey, W + 40, H);
      ctx.fillStyle = rgb(mix(pal.ground, [0, 0, 0], 0.25)); ctx.fillRect(-20, ey, W + 40, 6);
      {
        const off = x * 1.15, sp = 90;
        const s0 = Math.floor(off / sp);
        const len = 20 + speed * 120;
        for (let i = s0; i < s0 + W / sp + 3; i++) {
          const sx = i * sp - off;
          for (let k = 0; k < 3; k++) {
            const yy = ey + 14 + hash(i, 50 + k) * (H - ey - 18);
            ctx.fillStyle = rgb(mix(pal.ground, [255, 255, 255], 0.1 + hash(i, 60 + k) * 0.12), 0.7);
            ctx.fillRect(sx + hash(i, 70 + k) * sp, yy, len * (0.4 + hash(i, 80 + k)), 2);
          }
        }
      }
      // catenary poles 1.6
      {
        const off = x * 1.6, sp = 700;
        const s0 = Math.floor(off / sp) - 1;
        const pw = 10 + speed * 26, alpha = 1 - speed * 0.55;
        const tops: number[] = [];
        for (let i = s0; i < s0 + W / sp + 3; i++) {
          const sx = i * sp - off;
          tops.push(sx);
          ctx.fillStyle = `rgba(28,30,36,${alpha})`;
          ctx.fillRect(sx - pw / 2, H * 0.12, pw, H);
          ctx.fillRect(sx - pw / 2, H * 0.16, 120, 6);
        }
        ctx.strokeStyle = `rgba(20,22,26,${0.8})`; ctx.lineWidth = 1.6;
        for (const wy of [H * 0.17, H * 0.21]) {
          ctx.beginPath();
          for (let k = 0; k < tops.length - 1; k++) {
            const a = tops[k] ?? 0, b = tops[k + 1] ?? 0;
            ctx.moveTo(a, wy); ctx.quadraticCurveTo((a + b) / 2, wy + 34, b, wy);
          }
          ctx.stroke();
        }
      }
      ctx.restore();

      // window frame
      const m = Math.min(W, H) * 0.02, r = 44;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); roundRect(ctx, m, m, W - 2 * m, H - 2 * m, r, true);
      ctx.fillStyle = "#101217"; ctx.fill("evenodd");
      ctx.restore();
      ctx.save();
      roundRect(ctx, m, m, W - 2 * m, H - 2 * m, r); ctx.clip();
      ctx.shadowColor = "rgba(0,0,0,0.75)"; ctx.shadowBlur = 40; ctx.lineWidth = 30; ctx.strokeStyle = "rgba(0,0,0,0.9)";
      roundRect(ctx, m - 15, m - 15, W - 2 * m + 30, H - 2 * m + 30, r + 15); ctx.stroke();
      ctx.shadowBlur = 0;
      const refl = ctx.createLinearGradient(0, 0, W, H);
      refl.addColorStop(0.2, "rgba(255,255,255,0)"); refl.addColorStop(0.32, "rgba(255,255,255,0.06)");
      refl.addColorStop(0.38, "rgba(255,255,255,0.015)"); refl.addColorStop(0.44, "rgba(255,255,255,0.05)"); refl.addColorStop(0.5, "rgba(255,255,255,0)");
      ctx.fillStyle = refl; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    };

    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, cont = false) {
  if (!cont) ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
