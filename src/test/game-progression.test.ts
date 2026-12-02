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
import { scoresFor, type Team } from "@/lib/game/types";
describe("pointing rounds add to the quiz score", () => {
  const team = { id: "a", name: "A", color: "#fff", created_at: "2026-01-01", room_id: "r" } as Team;
  it("adds pointing points to correct answers", () => {
    expect(scoresFor([team], [{ team_id: "a", correct: true, points: 8 }], [{ team_id: "a", points: 7 }])[0]?.score).toBe(15);
  });
  it("ignores unrevealed pointing guesses and wrong answers", () => {
    expect(scoresFor([team], [{ team_id: "a", correct: false, points: 8 }], [{ team_id: "a", points: null }])[0]?.score).toBe(0);
  });
});
