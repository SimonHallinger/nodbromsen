import { describe, expect, it } from "vitest";
import { hasPendingAnswers } from "@/lib/game/progression";

describe("locked answers hold progression", () => {
  it("waits until every team that pulled the brake has answered", () => {
    expect(hasPendingAnswers([{ trip_index: 0, answered: true }, { trip_index: 0, answered: false }], 0)).toBe(true);
    expect(hasPendingAnswers([{ trip_index: 0, answered: true }, { trip_index: 0, answered: true }], 0)).toBe(false);
  });
  it("does not wait for teams that did not pull or for old rounds", () => {
    expect(hasPendingAnswers([], 0)).toBe(false);
    expect(hasPendingAnswers([{ trip_index: 0, answered: false }], 1)).toBe(false);
  });
});