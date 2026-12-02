import type { Database } from "@/integrations/supabase/types";
export type Room = Database["public"]["Tables"]["rooms"]["Row"];
export type Team = Database["public"]["Tables"]["teams"]["Row"];
export type Brake = Database["public"]["Tables"]["brakes"]["Row"];
export type QuizPointGuess = Database["public"]["Tables"]["quiz_point_guesses"]["Row"];
export type Phase = "lobby" | "travel" | "arrival" | "point" | "point_reveal" | "scores" | "final";
export type Trip = { trip_index: number; clues: string[]; destination: string | null };
export type LastBrake = { seq: number; team_id?: string; points?: number };
export const POINTS = [10, 8, 6, 4, 2] as const;
/** Max teams per room. Mirrors the cap in the join_room / pt_join RPCs – change both together. */
export const MAX_TEAMS = 30;

/** Seconds per clue, so the read-aloud has time to finish. Mirrors the rooms.clue_seconds default – change both together. */
export const DEFAULT_CLUE_SECONDS = 20;

/** The durations the setup screen offers. Mirrors the p_seconds check in the setup/settings RPCs – change both together. */
export const CLUE_SECOND_OPTIONS = [12, 20, 30, 45, 60] as const;

export function lastBrake(r: Room | null): LastBrake {
  const lb = (r?.last_brake ?? {}) as Record<string, unknown>;
  return {
    seq: Number(lb["seq"] ?? 0),
    ...(typeof lb["team_id"] === "string" ? { team_id: lb["team_id"] } : {}),
    ...(typeof lb["points"] === "number" ? { points: lb["points"] } : {}),
  };
}

/** Quiz points for correct answers plus 0–10 per pointing round between rounds. */
export function scoresFor(teams: Team[], brakes: Pick<Brake, "team_id" | "correct" | "points">[], pointGuesses: Pick<QuizPointGuess, "team_id" | "points">[] = []) {
  return teams
    .map((t) => ({
      team: t,
      score: brakes.filter((b) => b.team_id === t.id && b.correct).reduce((s, b) => s + b.points, 0)
        + pointGuesses.filter((g) => g.team_id === t.id).reduce((s, g) => s + (g.points ?? 0), 0),
    }))
    .sort((a, b) => b.score - a.score || a.team.created_at.localeCompare(b.team.created_at));
}

export function errMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Något gick fel";
}
