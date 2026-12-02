import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";
import { HOME, centralAngle, destination } from "@/lib/point/scoring";

export type GlobeArrow = { id: string; color: string; label: string; heading: number };
export type GlobeProps = {
  target: { name: string; lat: number; lng: number } | null;
  arrows: GlobeArrow[];
  spin: boolean;
};

const R = 1;
function toVec(lat: number, lng: number, r = R) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

function useEarthTexture() {
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch("/land.json").then((r) => r.json()).then((polys: number[][][][]) => {
      if (!alive) return;
      const W = 2048, H = 1024;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d")!;
      const sea = g.createLinearGradient(0, 0, 0, H);
      sea.addColorStop(0, "#16314f"); sea.addColorStop(0.5, "#1d4a70"); sea.addColorStop(1, "#16314f");
      g.fillStyle = sea; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(255,255,255,0.07)"; g.lineWidth = 1;
      for (let lng = -180; lng <= 180; lng += 15) { const x = ((lng + 180) / 360) * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let lat = -75; lat <= 75; lat += 15) { const y = ((90 - lat) / 180) * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.beginPath();
      for (const poly of polys) for (const ring of poly) {
        ring.forEach(([lng, lat], i) => {
          const x = (((lng ?? 0) + 180) / 360) * W, y = ((90 - (lat ?? 0)) / 180) * H;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        });
        g.closePath();
      }
      g.fillStyle = "#c9b98a"; g.fill("evenodd");
      g.strokeStyle = "#8a7a52"; g.lineWidth = 1.5; g.stroke();
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
      setTex(t);
    });
    return () => { alive = false; };
  }, []);
  return tex;
}

function arcPoints(a: { lat: number; lng: number }, b: { lat: number; lng: number }, n = 96) {
  const va = toVec(a.lat, a.lng).normalize(), vb = toVec(b.lat, b.lng).normalize();
  const ang = va.angleTo(vb);
  const h = 0.06 + ang * 0.12;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const v = ang < 1e-6 ? va.clone() : va.clone().multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang)).add(vb.clone().multiplyScalar(Math.sin(t * ang) / Math.sin(ang)));
    pts.push(v.normalize().multiplyScalar(R + 0.005 + Math.sin(Math.PI * t) * h));
  }
  return pts;
}

function Arc({ to, color, label, delay, width, highlight }: { to: { lat: number; lng: number }; color: string; label: string; delay: number; width: number; highlight?: boolean }) {
  const pts = useMemo(() => arcPoints(HOME, to), [to]);
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, width, 8, false), [pts, width]);
  const head = useRef<THREE.Mesh>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const t0 = useRef<number | null>(null);
  const end = pts[pts.length - 1]!, prev = pts[pts.length - 4]!;
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(prev).normalize()), [end, prev]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime;
    const p = Math.min(1, Math.max(0, (clock.elapsedTime - t0.current - delay) / 1.6));
    const e = 1 - Math.pow(1 - p, 3);
    const count = geo.index ? geo.index.count : 0;
    geo.setDrawRange(0, Math.floor((count * e) / 6) * 6);
    if (head.current) head.current.visible = p >= 1;
    if (labelRef.current) labelRef.current.style.opacity = p >= 1 ? "1" : "0";
  });
  return (
    <group>
      <mesh geometry={geo}><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      <mesh ref={head} position={end} quaternion={quat} visible={false}>
        <coneGeometry args={[width * 3.2, width * 9, 12]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <Html position={end.clone().multiplyScalar(1.04)} center zIndexRange={[highlight ? 20 : 10, 0]}>
        <div ref={labelRef} style={{ opacity: 0, transition: "opacity .4s", borderColor: color }}
          className={`pointer-events-none whitespace-nowrap rounded-full border-2 bg-background/85 px-2.5 py-0.5 font-bold text-foreground shadow-lg ${highlight ? "text-lg" : "text-sm"}`}>
          {label}
        </div>
      </Html>
    </group>
  );
}

function Marker({ lat, lng, color, size = 0.018 }: { lat: number; lng: number; color: string; size?: number }) {
  return <mesh position={toVec(lat, lng, R + 0.004)}><sphereGeometry args={[size, 16, 16]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>;
}

function Earth({ target, arrows, spin }: GlobeProps) {
  const tex = useEarthTexture();
  const dist = target ? centralAngle(HOME.lat, HOME.lng, target.lat, target.lng) : 0;
  return (
    <>
      <mesh>
        <sphereGeometry args={[R, 96, 96]} />
        {tex ? <meshStandardMaterial key={tex.uuid} map={tex} roughness={0.85} metalness={0} /> : <meshStandardMaterial color="#1d4a70" roughness={0.85} />}
      </mesh>
      <mesh scale={1.06}>
        <sphereGeometry args={[R, 64, 64]} />
        <meshBasicMaterial color="#7fb8ff" transparent opacity={0.08} side={THREE.BackSide} />
      </mesh>
      <Marker lat={HOME.lat} lng={HOME.lng} color="#ffffff" size={0.022} />
      <Html position={toVec(HOME.lat, HOME.lng, R + 0.03)} center zIndexRange={[5, 0]}>
        <div className="pointer-events-none -translate-y-5 whitespace-nowrap rounded-md bg-foreground px-2 py-0.5 text-xs font-black text-background">Göteborg</div>
      </Html>
      {target && (
        <>
          {arrows.map((a, i) => (
            <Arc key={a.id + target.name} to={destination(HOME.lat, HOME.lng, a.heading, dist)} color={a.color} label={a.label} delay={0.6 + i * 0.35} width={0.006} />
          ))}
          <Marker lat={target.lat} lng={target.lng} color="#ffd60a" size={0.026} />
          <Arc key={"truth" + target.name} to={target} color="#ffd60a" label={target.name} delay={0.6 + arrows.length * 0.35 + 0.4} width={0.009} highlight />
        </>
      )}
      <OrbitControls enableZoom={false} enablePan={false} autoRotate={spin} autoRotateSpeed={target ? 0.35 : 0.8} />
    </>
  );
}

export default function Globe(props: GlobeProps) {
  const home = toVec(HOME.lat, HOME.lng).normalize();
  const cam = home.clone().multiplyScalar(4.4);
  return (
    <div className="absolute inset-0" data-scene-ready>
      <Canvas camera={{ position: [cam.x, cam.y * 0.6 + 0.6, cam.z], fov: 40 }} dpr={[1, 2]}>
        <color attach="background" args={["#070b16"]} />
        <ambientLight intensity={0.9} />
        <directionalLight position={[4, 3, 5]} intensity={1.6} />
        <Stars radius={60} depth={30} count={2500} factor={3} fade speed={0.5} />
        <Earth {...props} />
      </Canvas>
    </div>
  );
}
