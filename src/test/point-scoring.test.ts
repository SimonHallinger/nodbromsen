import { describe, expect, it } from "vitest";
import { HOME, angleDiff, bearing, pointsFor } from "@/lib/point/scoring";

describe("peka på staden – poäng", () => {
  it("New York ligger åt nordväst från Göteborg (cirka 292°)", () => {
    expect(bearing(HOME.lat, HOME.lng, 40.7128, -74.006)).toBeCloseTo(291.87, 1);
  });
  it("felvinkeln räknas kortaste vägen runt", () => {
    expect(angleDiff(350, 10)).toBe(20);
    expect(angleDiff(10, 190)).toBe(180);
  });
  it("0° fel ger 100 p, 45° ger 50 p, 90° eller mer ger 0 p", () => {
    expect(pointsFor(0)).toBe(100);
    expect(pointsFor(45)).toBe(50);
    expect(pointsFor(90)).toBe(0);
    expect(pointsFor(150)).toBe(0);
  });
});
