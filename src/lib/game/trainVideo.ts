// Mirrors SQL public.nb_nearest_video – change both together.
export const VIDEO_POINTS = {
  norway: [60.6, 7.5],
  central: [50.9, 9.6],
  east: [44.8, 20.5],
  asia: [35.8, 137.7],
  northamerica: [41.9, -87.7],
  southamerica: [-22.95, -43.2],
  oceania: [-40.9, 175.0],
} as const;
export type TrainVideoKey = keyof typeof VIDEO_POINTS;

const rad = (d: number) => (d * Math.PI) / 180;
function dist(a: number, b: number, c: number, d: number) {
  const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(h));
}

export function nearestVideo(lat: number | null | undefined, lng: number | null | undefined): TrainVideoKey {
  if (lat == null || lng == null) return "norway";
  let best: TrainVideoKey = "norway", min = Infinity;
  for (const [k, [la, lo]] of Object.entries(VIDEO_POINTS) as [TrainVideoKey, readonly [number, number]][]) {
    const d = dist(lat, lng, la, lo);
    if (d < min) { min = d; best = k; }
  }
  return best;
}

export function isTrainVideoKey(v: unknown): v is TrainVideoKey {
  return typeof v === "string" && v in VIDEO_POINTS;
}
