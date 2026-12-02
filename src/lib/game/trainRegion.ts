// Mirrors SQL public.nb_region – change both together.
export type TrainRegion = "nordic" | "central" | "south" | "east" | "asia" | "northamerica" | "southamerica" | "africa" | "oceania";

export function regionFor(lat: number | null | undefined, lng: number | null | undefined): TrainRegion {
  if (lat == null || lng == null) return "nordic";
  if (lng < -150 && lat < 0) return "oceania";
  if (lng < -30) return lat >= 15 ? "northamerica" : "southamerica";
  if (lat < -10 && lng >= 110) return "oceania";
  if (lng >= 60) return "asia";
  if (lat < 35 || (lng >= 35 && lat < 42)) return "africa";
  if (lng >= 45 && lat < 50) return "asia";
  if (lat >= 55 && lng < 32) return "nordic";
  if (lat < 44.5) return "south";
  if (lng >= 17) return "east";
  return "central";
}

export function isTrainRegion(v: unknown): v is TrainRegion {
  return typeof v === "string" && ["nordic", "central", "south", "east", "asia", "northamerica", "southamerica", "africa", "oceania"].includes(v);
}
