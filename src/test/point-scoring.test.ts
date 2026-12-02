import { describe, expect, it } from "vitest";
import { HOME, angleDiff, bearing, pointsFor } from "@/lib/point/scoring";
import { correction, isBullseye, journeyCamera, roundOrigin, arrivalTime } from "@/lib/point/journey";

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

describe("kedjeresa och radar", () => {
  const tokyo = { name: "Tokyo", lat: 35.6762, lng: 139.6503 };
  const sydney = { name: "Sydney", lat: -33.8688, lng: 151.2093 };
  const buenosAires = { name: "Buenos Aires", lat: -34.6037, lng: -58.3816 };
  it("första rundan startar i Göteborg", () => {
    expect(roundOrigin({})).toEqual(HOME);
  });
  it("Tokyo används som nästa startpunkt, inte Göteborg", () => {
    const origin = roundOrigin({ origin_name: tokyo.name, origin_lat: tokyo.lat, origin_lng: tokyo.lng });
    expect(origin).toEqual(tokyo);
    expect(bearing(origin.lat, origin.lng, sydney.lat, sydney.lng)).toBeCloseTo(169.85, 0);
    expect(angleDiff(bearing(HOME.lat, HOME.lng, sydney.lat, sydney.lng), bearing(origin.lat, origin.lng, sydney.lat, sydney.lng))).toBeGreaterThan(70);
  });
  it("kameran flyger från Sydney till Buenos Aires", () => {
    expect(journeyCamera(sydney, buenosAires, 0, 2).focus.lat).toBeCloseTo(sydney.lat);
    const end = journeyCamera(sydney, buenosAires, arrivalTime(2), 2);
    expect(end.focus.lat).toBeCloseTo(buenosAires.lat);
    expect(end.focus.lng).toBeCloseTo(buenosAires.lng);
    expect(end.arrived).toBe(true);
  });
  it("feedback anger kortaste vridningen åt höger eller vänster över norr", () => {
    expect(correction(350, 10)).toBe(20);
    expect(correction(10, 350)).toBe(-20);
    expect(correction(90, 90)).toBe(0);
    expect(correction(0, 180)).toBe(-180);
  });
  it("bullseye gäller upp till och med 5 grader, utan extra poäng", () => {
    expect(isBullseye(0)).toBe(true);
    expect(isBullseye(5)).toBe(true);
    expect(isBullseye(5.01)).toBe(false);
    expect(isBullseye(null)).toBe(false);
    expect(pointsFor(5)).toBe(94);
  });
});
