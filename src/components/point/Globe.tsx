import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";
import { HOME, centralAngle, destination } from "@/lib/point/scoring";

export type GlobeArrow = { id: string; color: string; label: string; heading: number };
export type GlobeProps = {
  target: { name: string; lat: number; lng: number } | null;
  revealed?: boolean;
  arrows: GlobeArrow[];
  spin: boolean;
};

const R = 1;
const TRUTH = "#ff9a3c";
function toVec(lat: number, lng: number, r = R) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function useEarthTextures() {
  const [tex, setTex] = useState<{ map: THREE.CanvasTexture; glow: THREE.CanvasTexture } | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch("/land.json").then((r) => r.json()).then((polys: number[][][][]) => {
      if (!alive) return;
      const W = 2048, H = 1024;
      const path = new Path2D();
      for (const poly of polys) for (const ring of poly) {
        ring.forEach(([lng, lat], i) => {
          const x = (((lng ?? 0) + 180) / 360) * W, y = ((90 - (lat ?? 0)) / 180) * H;
          if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
        });
        path.closePath();
      }
      // Cloudy land/sea pattern
      const nw = 512, nh = 256;
      const nc = document.createElement("canvas"); nc.width = nw; nc.height = nh;
      const ng = nc.getContext("2d")!;
      const img = ng.createImageData(nw, nh);
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        let n = 0, amp = 0.5, f = 6 / nw;
        for (let o = 0; o < 5; o++) { n += amp * noise(x * f * nw / 64, y * f * nw / 64); amp *= 0.5; f *= 2; }
        const i = (y * nw + x) * 4, v = Math.floor(n * 255);
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
      }
      ng.putImageData(img, 0, 0);

      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d")!;
      g.fillStyle = "#0a1f3d"; g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.18; g.globalCompositeOperation = "screen"; g.drawImage(nc, 0, 0, W, H);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      g.save(); g.clip(path, "evenodd");
      g.fillStyle = "#3b4f66"; g.fillRect(0, 0, W, H);
      g.globalAlpha = 0.55; g.globalCompositeOperation = "multiply"; g.drawImage(nc, 0, 0, W, H);
      g.globalCompositeOperation = "screen"; g.globalAlpha = 0.25; g.drawImage(nc, 0, 0, W, H);
      g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      g.strokeStyle = "rgba(90,200,255,0.35)"; g.lineWidth = 7; g.stroke(path);
      g.strokeStyle = "#8ee8ff"; g.lineWidth = 2; g.stroke(path);

      const gc = document.createElement("canvas"); gc.width = W; gc.height = H;
      const gg = gc.getContext("2d")!;
      gg.fillStyle = "#000"; gg.fillRect(0, 0, W, H);
      gg.strokeStyle = "rgba(60,180,255,0.5)"; gg.lineWidth = 8; gg.stroke(path);
      gg.strokeStyle = "#7fe0ff"; gg.lineWidth = 2.5; gg.stroke(path);

      const mk = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };
      setTex({ map: mk(c), glow: mk(gc) });
    });
    return () => { alive = false; };
  }, []);
  return tex;
}

const atmoMat = () => new THREE.ShaderMaterial({
  transparent: true, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false,
  uniforms: { c: { value: new THREE.Color("#4fb4ff") } },
  vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vP = mv.xyz; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 c; varying vec3 vN; varying vec3 vP; void main(){ float i = pow(max(0., 0.65 - dot(vN, vec3(0.,0.,1.))), 2.5); gl_FragColor = vec4(c, clamp(i,0.,1.)); }`,
});
const rimMat = () => new THREE.ShaderMaterial({
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  uniforms: { c: { value: new THREE.Color("#6cc8ff") } },
  vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vP = mv.xyz; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 c; varying vec3 vN; varying vec3 vP; void main(){ float f = 1. - max(0., dot(vN, normalize(-vP))); gl_FragColor = vec4(c, pow(f, 2.5) * 0.9); }`,
});

function arcPoints(a: { lat: number; lng: number }, b: { lat: number; lng: number }, n = 120) {
  const va = toVec(a.lat, a.lng).normalize(), vb = toVec(b.lat, b.lng).normalize();
  const ang = va.angleTo(vb);
  const h = 0.12 + ang * 0.16;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const v = ang < 1e-6 ? va.clone() : va.clone().multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang)).add(vb.clone().multiplyScalar(Math.sin(t * ang) / Math.sin(ang)));
    pts.push(v.normalize().multiplyScalar(R + 0.005 + Math.sin(Math.PI * t) * h));
  }
  return pts;
}

function Tag({ position, color, children, big, refEl }: { position: THREE.Vector3; color: string; children: React.ReactNode; big?: boolean; refEl?: React.Ref<HTMLDivElement> }) {
  return (
    <Html position={position} center zIndexRange={[big ? 20 : 10, 0]}>
      <div ref={refEl} style={{ borderColor: color, boxShadow: `0 0 12px ${color}66`, transition: "opacity .4s" }}
        className={`pointer-events-none -translate-y-4 whitespace-nowrap rounded-sm border bg-background/80 px-2 py-0.5 font-bold text-foreground backdrop-blur-sm ${big ? "text-lg" : "text-xs"}`}>
        {children}
      </div>
    </Html>
  );
}

function Arc({ to, color, label, delay, width, highlight }: { to: { lat: number; lng: number }; color: string; label?: string; delay: number; width: number; highlight?: boolean }) {
  const pts = useMemo(() => arcPoints(HOME, to), [to]);
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, width, 8, false), [pts, width]);
  const glowGeo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, width * 3, 8, false), [pts, width]);
  const head = useRef<THREE.Mesh>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const t0 = useRef<number | null>(null);
  const curve = useMemo(() => new THREE.CatmullRomCurve3(pts), [pts]);
  const end = pts[pts.length - 1]!;
  useEffect(() => () => { geo.dispose(); glowGeo.dispose(); }, [geo, glowGeo]);
  useFrame(({ clock }) => {
    if (t0.current === null) t0.current = clock.elapsedTime;
    const p = Math.min(1, Math.max(0, (clock.elapsedTime - t0.current - delay) / 1.8));
    const e = 1 - Math.pow(1 - p, 3);
    for (const g of [geo, glowGeo]) { const n = g.index ? g.index.count : 0; g.setDrawRange(0, Math.floor((n * e) / 6) * 6); }
    if (head.current) {
      head.current.visible = p > 0;
      const u = Math.max(0.001, Math.min(0.999, e));
      head.current.position.copy(curve.getPointAt(u));
      head.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(u));
    }
    if (labelRef.current) labelRef.current.style.opacity = p >= 1 ? "1" : "0";
  });
  return (
    <group>
      <mesh geometry={glowGeo}><meshBasicMaterial color={color} transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
      <mesh geometry={geo}><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      <mesh ref={head} visible={false}>
        <coneGeometry args={[width * 3.5, width * 10, 12]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      {label && <Tag position={end.clone().multiplyScalar(1.02)} color={color} big={!!highlight} refEl={labelRef}>{label}</Tag>}
    </group>
  );
}

function TargetMarker({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const pos = useMemo(() => toVec(lat, lng, R + 0.003), [lat, lng]);
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), pos.clone().normalize()), [pos]);
  const rings = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)];
  useFrame(({ clock }) => {
    rings.forEach((r, i) => {
      if (!r.current) return;
      const t = (clock.elapsedTime * 0.6 + i * 0.5) % 1;
      r.current.scale.setScalar(0.4 + t * 2.2);
      (r.current.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    });
  });
  return (
    <group position={pos} quaternion={quat}>
      <mesh><circleGeometry args={[0.02, 24]} /><meshBasicMaterial color={TRUTH} toneMapped={false} /></mesh>
      <mesh><circleGeometry args={[0.045, 24]} /><meshBasicMaterial color={TRUTH} transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
      {rings.map((r, i) => (
        <mesh key={i} ref={r}><ringGeometry args={[0.04, 0.048, 48]} /><meshBasicMaterial color={TRUTH} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} /></mesh>
      ))}
      <Tag position={new THREE.Vector3(0, 0, 0.03)} color={TRUTH} big>{name}</Tag>
    </group>
  );
}

function Orbits() {
  const g = useRef<THREE.Group>(null);
  useFrame((_, d) => { if (g.current) g.current.rotation.y += Math.min(d, 0.05) * 0.03; });
  const dots = useMemo(() => {
    const geo = new THREE.BufferGeometry(); const arr: number[] = [];
    for (let i = 0; i < 180; i++) { const a = (i / 180) * Math.PI * 2; arr.push(Math.cos(a) * 1.35, -1.12, Math.sin(a) * 1.35); }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); return geo;
  }, []);
  return (
    <group ref={g}>
      {[[1.55, 0.35, 0.2], [1.8, -0.25, 0.9], [2.1, 0.15, -0.6]].map(([r, x, z], i) => (
        <mesh key={i} rotation={[Math.PI / 2 + (x ?? 0), 0, z ?? 0]}>
          <ringGeometry args={[r!, r! + 0.004, 160]} />
          <meshBasicMaterial color="#5fb0ff" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      <points geometry={dots}><pointsMaterial color="#5fb0ff" size={0.012} transparent opacity={0.5} /></points>
    </group>
  );
}

function CameraRig({ focus, controls }: { focus: THREE.Vector3 | null; controls: React.RefObject<any> }) {
  const { camera } = useThree();
  const until = useRef(0);
  const goal = useRef<THREE.Vector3 | null>(null);
  useEffect(() => {
    if (!focus) { goal.current = null; return; }
    goal.current = focus.clone().normalize().multiplyScalar(camera.position.length());
    until.current = performance.now() + 2600;
  }, [focus, camera]);
  useFrame((_, d) => {
    if (!goal.current || performance.now() > until.current) return;
    const k = 1 - Math.exp(-Math.min(d, 0.05) * 3);
    const len = camera.position.length();
    camera.position.lerp(goal.current, k).setLength(len);
    controls.current?.update();
  });
  return null;
}

function Earth({ target, revealed, arrows, spin }: GlobeProps) {
  const tex = useEarthTextures();
  const atmo = useMemo(atmoMat, []), rim = useMemo(rimMat, []);
  const controls = useRef<any>(null);
  const dist = target ? centralAngle(HOME.lat, HOME.lng, target.lat, target.lng) : 0;
  const focus = useMemo(() => {
    if (!target) return null;
    const a = toVec(HOME.lat, HOME.lng).normalize(), b = toVec(target.lat, target.lng).normalize();
    return revealed ? a.add(b).normalize().lerp(a, 0.35) : b;
  }, [target, revealed]);
  const animating = !!target;
  const homeTag = useMemo(() => toVec(HOME.lat, HOME.lng, R + 0.02), []);
  return (
    <>
      <mesh>
        <sphereGeometry args={[R, 128, 128]} />
        {tex ? <meshStandardMaterial key={tex.map.uuid} map={tex.map} emissiveMap={tex.glow} emissive="#ffffff" emissiveIntensity={0.9} roughness={0.7} metalness={0.1} />
          : <meshStandardMaterial color="#0a1f3d" roughness={0.8} />}
      </mesh>
      <mesh scale={1.001}><sphereGeometry args={[R, 96, 96]} /><primitive object={rim} attach="material" /></mesh>
      <mesh scale={1.18}><sphereGeometry args={[R, 96, 96]} /><primitive object={atmo} attach="material" /></mesh>
      <Orbits />
      <mesh position={toVec(HOME.lat, HOME.lng, R + 0.004)}><sphereGeometry args={[0.018, 16, 16]} /><meshBasicMaterial color="#ffffff" toneMapped={false} /></mesh>
      {tex && <Tag position={homeTag} color="#8ee8ff">Göteborg</Tag>}
      {target && <TargetMarker lat={target.lat} lng={target.lng} name={target.name} />}
      {target && revealed && (
        <>
          {arrows.map((a, i) => (
            <Arc key={a.id + target.name} to={destination(HOME.lat, HOME.lng, a.heading, dist)} color={a.color} label={a.label} delay={1.4 + i * 0.45} width={0.005} />
          ))}
          <Arc key={"truth" + target.name} to={target} color={TRUTH} delay={1.4 + arrows.length * 0.45 + 0.5} width={0.007} />
        </>
      )}
      <CameraRig focus={focus} controls={controls} />
      <OrbitControls ref={controls} enableZoom={false} enablePan={false} autoRotate={spin && !animating} autoRotateSpeed={0.6} />
    </>
  );
}

export default function Globe(props: GlobeProps) {
  const home = toVec(HOME.lat, HOME.lng).normalize();
  const cam = home.clone().multiplyScalar(4.6);
  return (
    <div className="absolute inset-0" data-scene-ready>
      <Canvas camera={{ position: [cam.x, cam.y * 0.6 + 0.6, cam.z], fov: 40 }} dpr={[1, 2]}>
        <color attach="background" args={["#040a1c"]} />
        <ambientLight intensity={0.7} color="#9cc8ff" />
        <directionalLight position={[4, 3, 5]} intensity={1.4} color="#cfe6ff" />
        <Stars radius={60} depth={30} count={2000} factor={2.5} fade speed={0.3} />
        <Earth {...props} />
      </Canvas>
    </div>
  );
}
