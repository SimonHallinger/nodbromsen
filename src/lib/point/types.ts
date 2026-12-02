import type { Database } from "@/integrations/supabase/types";
export type PRoom = Database["public"]["Tables"]["point_rooms"]["Row"];
export type PTeam = Database["public"]["Tables"]["point_teams"]["Row"];
export type PGuess = Database["public"]["Tables"]["point_guesses"]["Row"];

export function pointScores(teams: PTeam[], guesses: PGuess[]) {
  return teams
    .map((t) => ({ team: t, score: guesses.filter((g) => g.team_id === t.id).reduce((s, g) => s + g.points, 0) }))
    .sort((a, b) => b.score - a.score || a.team.created_at.localeCompare(b.team.created_at));
}
