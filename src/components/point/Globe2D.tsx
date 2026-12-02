import { useEffect, useRef } from "react";
import { HOME, centralAngle, destination } from "@/lib/point/scoring";
import { journeyCamera, flightStart, type GlobeProps } from "@/lib/point/journey";

/** Canvas-only globe in the same hologram style, used when the browser has no WebGL. */
const TRUTH = "#f2cc58";
const D = Math.PI / 180;
type LL = { lat: number; lng: number };

function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function buildTexture(polys: number[][][][]) {
  const W = 1024, H = 512;
  const path = new Path2D();
  for (const poly of polys) for (const ring of poly) {
    ring.forEach(([lng, lat], i) => {
      const x = (((lng ?? 0) + 180) / 360) * W, y = ((90 - (lat ?? 0)) / 180) * H;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    });
    path.closePath();
  }
  const nc = document.createElement("canvas"); nc.width = 256; nc.height = 128;
  const ng = nc.getContext("2d"); if (!ng) return null; const img = ng.createImageData(256, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    let n = 0, amp = 0.5, f = 0.05;
    for (let o = 0; o < 4; o++) { n += amp * noise(x * f, y * f); amp *= 0.5; f *= 2; }
    const i = (y * 256 + x) * 4, v = Math.floor(n * 255);
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  ng.putImageData(img, 0, 0);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); if (!g) return null;
  g.fillStyle = "#0a1f3d"; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.15; g.globalCompositeOperation = "screen"; g.drawImage(nc, 0, 0, W, H);
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  g.save(); g.clip(path, "evenodd");
  g.fillStyle = "#3b4f66"; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.5; g.globalCompositeOperation = "multiply"; g.drawImage(nc, 0, 0, W, H);
  g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  g.strokeStyle = "rgba(90,200,255,0.45)"; g.lineWidth = 4; g.stroke(path);
  g.strokeStyle = "#9eefff"; g.lineWidth = 1.2; g.stroke(path);
  return { data: g.getImageData(0, 0, W, H).data, W, H };
}

function slerp(a: LL, b: LL, n: number) {
  const v = (p: LL) => [Math.cos(p.lat * D) * Math.cos(p.lng * D), Math.cos(p.lat * D) * Math.sin(p.lng * D), Math.sin(p.lat * D)];
  const va = v(a), vb = v(b);
  const ang = Math.acos(Math.min(1, (va[0] ?? 0) * (vb[0] ?? 0) + (va[1] ?? 0) * (vb[1] ?? 0) + (va[2] ?? 0) * (vb[2] ?? 0)));
  const out: { p: LL; t: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s1 = ang < 1e-6 ? 1 - t : Math.sin((1 - t) * ang) / Math.sin(ang), s2 = ang < 1e-6 ? t : Math.sin(t * ang) / Math.sin(ang);
    const x = (va[0] ?? 0) * s1 + (vb[0] ?? 0) * s2, y = (va[1] ?? 0) * s1 + (vb[1] ?? 0) * s2, z = (va[2] ?? 0) * s1 + (vb[2] ?? 0) * s2;
    out.push({ p: { lat: Math.atan2(z, Math.hypot(x, y)) / D, lng: Math.atan2(y, x) / D }, t });
  }
  return { pts: out, ang };
}

export default function Globe2D(props: GlobeProps) {
  const cv = useRef<HTMLCanvasElement>(null);
  const live = useRef(props); live.current = props;
  useEffect(() => {
    const canvas = cv.current; if (!canvas) return; const ctx = canvas.getContext("2d"); if (!ctx) return;
    let tex: ReturnType<typeof buildTexture> | null = null;
    let alive = true, raf = 0, last = performance.now();
    void fetch("/land.json").then((r) => r.json()).then((p) => { if (alive) tex = buildTexture(p); });
    const view = { lat: 30, lng: HOME.lng };
    let revealAt = 0, revealKey = "";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stars = Array.from({ length: 220 }, () => [Math.random(), Math.random(), Math.random()]);
    let buf: ImageData | null = null, bufCanvas: HTMLCanvasElement | null = null;

    const frame = (now: number) => {
      if (!alive) return;
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      const { origin = HOME, target, revealed, arrows, spin } = live.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // focus
      const key = target && revealed ? origin.name + target.name : "";
      if (key && key !== revealKey) { revealKey = key; revealAt = now; }
      if (!key) revealKey = "";
      let goal: LL | null = null;
      const shot = journeyCamera(origin, revealed ? target : null, (now - revealAt) / 1000, arrows.length, reduced);
      if (revealed || !spin) goal = shot.focus;
      if (goal) {
        const k = 1 - Math.exp(-dt * 2.5);
        view.lat += (goal.lat - view.lat) * k;
        view.lng += ((((goal.lng - view.lng) % 360) + 540) % 360 - 180) * k;
      } else if (spin && !reduced) { view.lng -= dt * 6; view.lat += (25 - view.lat) * dt; }

      const R = Math.min(w, h) * (revealed ? 1.75 / shot.distance : 0.38), cx = w * 0.5, cy = h * 0.52;
      const p0 = view.lat * D, l0 = view.lng * D, sp0 = Math.sin(p0), cp0 = Math.cos(p0);
      const proj = (p: LL, r = 1) => {
        const ph = p.lat * D, dl = p.lng * D - l0;
        const x = Math.cos(ph) * Math.sin(dl), y = cp0 * Math.sin(ph) - sp0 * Math.cos(ph) * Math.cos(dl);
        const z = sp0 * Math.sin(ph) + cp0 * Math.cos(ph) * Math.cos(dl);
        return { x: cx + x * R * r, y: cy - y * R * r, vis: z > 0 || Math.hypot(x, y) * r > 1.0 };
      };

      // background
      ctx.fillStyle = "#040a1c"; ctx.fillRect(0, 0, w, h);
      for (const [sx, sy, sb] of stars) { ctx.fillStyle = `rgba(190,220,255,${0.2 + (sb ?? 0) * 0.6})`; ctx.fillRect((sx ?? 0) * w, (sy ?? 0) * h, 1.2, 1.2); }
      // orbit rings
      ctx.save(); ctx.strokeStyle = "rgba(95,176,255,0.2)"; ctx.lineWidth = 1;
      [[1.55, 0.25, -0.2], [1.85, 0.18, 0.25], [2.15, 0.3, 0.05]].forEach(([r, f, rot]) => {
        ctx.beginPath(); ctx.ellipse(cx, cy, R * (r ?? 0), R * (r ?? 0) * (f ?? 0), (rot ?? 0) + now * 0.00002, 0, Math.PI * 2); ctx.stroke();
      });
      ctx.fillStyle = "rgba(95,176,255,0.5)";
      for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; ctx.fillRect(cx + Math.cos(a) * R * 1.3, cy + R * 1.12 + Math.sin(a) * R * 0.18, 1.5, 1.5); }
      ctx.restore();
      // atmosphere
      const atm = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.25);
      atm.addColorStop(0, "rgba(79,180,255,0.55)"); atm.addColorStop(0.35, "rgba(79,180,255,0.18)"); atm.addColorStop(1, "rgba(79,180,255,0)");
      ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, Math.PI * 2); ctx.fill();

      // earth raster
      const S = Math.max(64, Math.min(520, Math.round(R * 2)));
      if (!buf || buf.width !== S) { buf = new ImageData(S, S); bufCanvas = document.createElement("canvas"); bufCanvas.width = S; bufCanvas.height = S; }
      const d = buf.data;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const x = (i + 0.5) / S * 2 - 1, y = 1 - (j + 0.5) / S * 2, rho = Math.hypot(x, y), o = (j * S + i) * 4;
        if (rho > 1) { d[o + 3] = 0; continue; }
        const c = Math.asin(rho), sc = Math.sin(c), cc = Math.cos(c);
        const lat = rho < 1e-9 ? p0 : Math.asin(cc * sp0 + (y * sc * cp0) / rho);
        const lng = l0 + Math.atan2(x * sc, rho * cc * cp0 - y * sc * sp0);
        let r = 10, g = 31, b = 61;
        if (tex) {
          const u = ((((lng / D + 180) % 360) + 360) % 360) / 360, v = (90 - lat / D) / 180;
          const ti = (Math.min(tex.H - 1, Math.floor(v * tex.H)) * tex.W + Math.floor(u * tex.W)) * 4;
          r = (tex.data[ti] ?? 0); g = (tex.data[ti + 1] ?? 0); b = (tex.data[ti + 2] ?? 0);
        }
        const shade = 0.55 + 0.45 * cc, rim = Math.pow(rho, 6) * 120;
        d[o] = Math.min(255, r * shade + rim * 0.3); d[o + 1] = Math.min(255, g * shade + rim * 0.7); d[o + 2] = Math.min(255, b * shade + rim); d[o + 3] = 255;
      }
      bufCanvas?.getContext("2d")?.putImageData(buf, 0, 0);
      ctx.imageSmoothingEnabled = true;
      if (bufCanvas) ctx.drawImage(bufCanvas, cx - R, cy - R, R * 2, R * 2);

      const tag = (x: number, y: number, text: string, color: string, big = false) => {
        ctx.font = `bold ${big ? 16 : 12}px system-ui, sans-serif`;
        const tw = ctx.measureText(text).width, ph = big ? 24 : 19, px = x - tw / 2 - 7, py = y - ph - 10;
        ctx.fillStyle = "rgba(6,12,28,0.82)"; ctx.fillRect(px, py, tw + 14, ph);
        ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.shadowColor = color; ctx.shadowBlur = 10; ctx.strokeRect(px, py, tw + 14, ph); ctx.shadowBlur = 0;
        ctx.fillStyle = "#f1f5ff"; ctx.textBaseline = "middle"; ctx.fillText(text, px + 7, py + ph / 2 + 1);
      };

      const drawArc = (to: LL, color: string, delay: number, width: number, label?: string) => {
        const { pts, ang } = slerp(origin, to, 90);
        const p = reduced ? 1 : Math.min(1, Math.max(0, ((now - revealAt) / 1000 - delay) / (color === TRUTH ? 4 : 1.8)));
        if (p <= 0) return;
        const e = 1 - Math.pow(1 - p, 3), hgt = 0.12 + ang * 0.16;
        const scr = pts.filter((q) => q.t <= e).map((q) => proj(q.p, 1 + Math.sin(Math.PI * q.t) * hgt));
        for (const [lw, a] of [[width * 4, 0.25], [width, 1]] as const) {
          ctx.strokeStyle = color; ctx.globalAlpha = a; ctx.lineWidth = lw; ctx.lineCap = "round";
          ctx.beginPath(); let pen = false;
          for (const s of scr) { if (!s.vis) { pen = false; continue; } if (pen) ctx.lineTo(s.x, s.y); else { ctx.moveTo(s.x, s.y); pen = true; } }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        const head = scr[scr.length - 1];
        if (head?.vis) { ctx.fillStyle = "#fff"; ctx.shadowColor = color; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(head.x, head.y, width * 1.4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
        if (label && p >= 1) { const end = proj(to); if (end.vis) tag(end.x, end.y - 34, label, color); }
      };

      // home
      const hp = proj(origin);
      if (hp.vis) { ctx.fillStyle = "#fff"; ctx.shadowColor = "#8ee8ff"; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(hp.x, hp.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; tag(hp.x, hp.y, origin.name, "#8ee8ff"); }

      if (target) {
        const tp = proj(target);
        if (tp.vis) {
          for (let i = 0; i < 2; i++) {
            const t = (now / 1000 * 0.6 + i * 0.5) % 1;
            ctx.strokeStyle = TRUTH; ctx.globalAlpha = 1 - t; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(tp.x, tp.y, 6 + t * 30, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.globalAlpha = 1; ctx.fillStyle = TRUTH; ctx.shadowColor = TRUTH; ctx.shadowBlur = 18;
          ctx.beginPath(); ctx.arc(tp.x, tp.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        }
        if (revealed) {
          const dist = centralAngle(origin.lat, origin.lng, target.lat, target.lng);
          arrows.forEach((a, i) => drawArc(destination(origin.lat, origin.lng, a.heading, dist), a.color, 1.4 + i * 0.45, 2.5, a.label));
          drawArc(target, TRUTH, flightStart(arrows.length), 3.5);
        }
        if (tp.vis) tag(tp.x, tp.y - 6, target.name, TRUTH, true);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);
  return <div className="absolute inset-0" data-scene-ready><canvas ref={cv} className="h-full w-full" /></div>;
}
