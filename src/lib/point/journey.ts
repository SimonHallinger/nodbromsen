import { bearing, centralAngle, destination, HOME } from "./scoring";

export type Place = { name: string; lat: number; lng: number };
export type GlobeArrow = { id: string; color: string; label: string; heading: number };
export type GlobeProps = { origin?: Place; target: Place | null; revealed?: boolean; arrows: GlobeArrow[]; spin: boolean };

export function roundOrigin(room: { origin_name?: string; origin_lat?: number; origin_lng?: number }): Place {
  return { name: room.origin_name ?? HOME.name, lat: room.origin_lat ?? HOME.lat, lng: room.origin_lng ?? HOME.lng };
}

/** Positive is a clockwise (right) turn; -180 is the equally short left turn. */
export function correction(heading: number, truth: number) {
  return ((truth - heading + 540) % 360 + 360) % 360 - 180;
}

export function isBullseye(error: number | null | undefined) {
  return error != null && error >= 0 && error <= 5;
}

export const flightStart = (teamCount: number) => 1.9 + teamCount * 0.45;
export const arrivalTime = (teamCount: number) => flightStart(teamCount) + 4;

/** Shared choreography for the WebGL and orthographic camera. */
export function journeyCamera(origin: Place, target: Place | null, elapsed: number, teamCount: number, reduced = false) {
  if (!target) return { focus: origin, distance: 4.6, arrived: false };
  if (reduced) return { focus: target, distance: 4, arrived: true };
  const progress = Math.max(0, Math.min(1, (elapsed - flightStart(teamCount)) / 4));
  const eased = progress * progress * (3 - 2 * progress);
  const angle = centralAngle(origin.lat, origin.lng, target.lat, target.lng);
  const focus = destination(origin.lat, origin.lng, bearing(origin.lat, origin.lng, target.lat, target.lng), angle * eased);
  return { focus, distance: elapsed < flightStart(teamCount) ? 2.9 : 2.9 + Math.sin(progress * Math.PI) * 1.1 + progress * 0.6, arrived: progress >= 1 };
}