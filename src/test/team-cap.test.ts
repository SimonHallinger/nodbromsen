import { describe, expect, it } from "vitest";
import { MAX_TEAMS } from "@/lib/game/types";

describe("team cap", () => {
  it("lets up to 30 teams into a room", () => {
    expect(MAX_TEAMS).toBe(30);
  });
});
