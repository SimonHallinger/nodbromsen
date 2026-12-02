// Mirrors pt_bearing / pt_angle_diff / pt_points in SQL – change both together.
export const HOME = { name: "Göteborg", lat: 57.7089, lng: 11.9746 } as const;

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Initial great-circle bearing (0–360, 0 = north) from point 1 to point 2. */
export function bearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dl = rad(lng2 - lng1);
  const y = Math.sin(dl) * Math.cos(rad(lat2));
  const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(dl);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Smallest difference between two headings, 0–180. */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

/** 0° off = 100 p, falling linearly to 0 p at 90° off. */
export function pointsFor(errorDeg: number): number {
  return Math.max(0, Math.round(100 * (1 - errorDeg / 90)));
}

/** Central angle (radians) between two points. */
export function centralAngle(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Point reached travelling `angle` radians along a great circle at `brg` degrees. */
export function destination(lat: number, lng: number, brg: number, angle: number): { lat: number; lng: number } {
  const p1 = rad(lat), l1 = rad(lng), b = rad(brg);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(angle) + Math.cos(p1) * Math.sin(angle) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(angle) * Math.cos(p1), Math.cos(angle) - Math.sin(p1) * Math.sin(p2));
  return { lat: deg(p2), lng: ((deg(l2) + 540) % 360) - 180 };
}
