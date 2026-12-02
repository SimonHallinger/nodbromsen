import { describe, expect, it } from "vitest";
import { nearestVideo } from "./trainVideo";

describe("nearestVideo", () => {
  it.each([
    ["Bergen", 60.39, 5.32, "norway"],
    ["Stockholm", 59.33, 18.07, "norway"],
    ["Paris", 48.86, 2.35, "central"],
    ["Barcelona", 41.39, 2.17, "central"],
    ["Kairo", 30.04, 31.24, "east"],
    ["Delhi", 28.61, 77.21, "east"],
    ["Bangkok", 13.76, 100.5, "asia"],
    ["Mexico City", 19.43, -99.13, "northamerica"],
    ["Kapstaden", -33.92, 18.42, "southamerica"],
    ["Sydney", -33.87, 151.21, "oceania"],
  ])("%s → %s", (_n, lat, lng, key) => expect(nearestVideo(lat, lng)).toBe(key));
  it("saknade koordinater ger Bergensbanen", () => expect(nearestVideo(null, null)).toBe("norway"));
});
