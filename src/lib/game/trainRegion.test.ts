import { describe, expect, it } from "vitest";
import { regionFor } from "./trainRegion";

describe("regionFor", () => {
  it.each([
    ["Stockholm", 59.33, 18.07, "nordic"],
    ["Reykjavik", 64.15, -21.94, "nordic"],
    ["London", 51.51, -0.13, "central"],
    ["Berlin", 52.52, 13.4, "central"],
    ["Rom", 41.9, 12.5, "south"],
    ["Madrid", 40.42, -3.7, "south"],
    ["Warszawa", 52.23, 21.01, "east"],
    ["Moskva", 55.76, 37.62, "east"],
    ["Tokyo", 35.68, 139.69, "asia"],
    ["Mumbai", 19.08, 72.88, "asia"],
    ["New York", 40.71, -74.0, "northamerica"],
    ["Lima", -12.05, -77.04, "southamerica"],
    ["Kairo", 30.04, 31.24, "africa"],
    ["Dubai", 25.2, 55.27, "africa"],
    ["Sydney", -33.87, 151.21, "oceania"],
    ["Auckland", -36.85, 174.76, "oceania"],
  ])("%s → %s", (_n, lat, lng, region) => expect(regionFor(lat, lng)).toBe(region));
  it("saknade koordinater ger Norden", () => expect(regionFor(null, null)).toBe("nordic"));
});
