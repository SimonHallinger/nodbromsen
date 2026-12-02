import { describe, expect, it } from "vitest";
import { canJoinGame, clueSchema, suggestionInput, cleanSuggestedClue } from "@/lib/game/setup";

describe("Game setup", () => {
  it("removes point prefixes from generated clue values", () => {
    expect(cleanSuggestedClue("10 poäng: En stad vid havet.")).toBe("En stad vid havet.");
    expect(cleanSuggestedClue("8 poäng: En hamnstad.")).toBe("En hamnstad.");
    expect(cleanSuggestedClue("År 10 grundades staden.")).toBe("År 10 grundades staden.");
  });
  it("blocks players until the host opens the room", () => {
    expect(canJoinGame({ joins_open: false })).toBe(false);
    expect(canJoinGame({ joins_open: true })).toBe(true);
  });
  it("requires five filled clues for a destination", () => {
    expect(clueSchema.safeParse(["A", "B", "C", "D", "E"]).success).toBe(true);
    expect(clueSchema.safeParse(["A", "B", "C", "D"]).success).toBe(false);
    expect(clueSchema.safeParse(["A", "B", "C", "D", " "]).success).toBe(false);
  });
  it("requires a host secret for AI suggestions", () => {
    expect(suggestionInput.safeParse({ code: "ABCD", city: "Göteborg" }).success).toBe(false);
    expect(suggestionInput.safeParse({ code: "ABCD", city: "Göteborg", secret: "00000000-0000-4000-8000-000000000001" }).success).toBe(true);
  });
});