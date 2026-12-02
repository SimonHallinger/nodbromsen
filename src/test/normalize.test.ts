import { describe, expect, it } from "vitest";
import { isCorrect, normalizeAnswer } from "@/lib/game/normalize";

describe("rättning", () => {
  it("normaliserar å/ä/ö och tar bort tecken", () => {
    expect(normalizeAnswer("Göteborg!")).toBe("goteborg");
    expect(normalizeAnswer("Malmö C")).toBe("malmoc");
  });
  it("kort ord (≤3) kräver exakt", () => {
    expect(isCorrect("Rom", ["Rom"])).toBe(true);
    expect(isCorrect("Ron", ["Rom"])).toBe(false);
  });
  it("≤6 tecken tillåter 1 fel", () => {
    expect(isCorrect("Pariss", ["Paris"])).toBe(true);
    expect(isCorrect("Parsss", ["Paris"])).toBe(false);
  });
  it("längre ord tillåter 2 fel", () => {
    expect(isCorrect("Stokholmm", ["Stockholm"])).toBe(true);
    expect(isCorrect("Stokolmmm", ["Stockholm"])).toBe(false);
  });
});
