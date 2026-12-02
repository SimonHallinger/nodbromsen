import { z } from "zod";

export const clueSchema = z.array(z.string().trim().min(1).max(600)).length(5);
export function cleanSuggestedClue(text: string) {
  return text.replace(/^\s*(?:\*\*)?(?:10|8|6|4|2)\s*(?:poäng|p)\s*[:.\-–]\s*(?:\*\*)?\s*/i, "").trim();
}
export const suggestionInput = z.object({
  code: z.string().regex(/^[A-Z]{4}$/),
  secret: z.string().uuid(),
  city: z.string().trim().min(2).max(100),
});
export const setupSchema = z.object({
  code: z.string(),
  joins_open: z.boolean(),
  phase: z.string(),
  rounds: z.number(),
  seconds: z.number(),
  city: z.string(),
  clues: z.array(z.string()).length(5),
  origin: z.string().default("Göteborg"),
  point_enabled: z.boolean().default(true),
  round_list: z.array(z.object({ index: z.number(), city: z.string(), clues: z.array(z.string()).length(5), lat: z.number().nullable().optional(), lng: z.number().nullable().optional() })).default([]),
});

export function canJoinGame(room: { joins_open: boolean }) {
  return room.joins_open;
}
export const citySuggestionInput = z.object({
  code: z.string().regex(/^[A-Z]{4}$/),
  secret: z.string().uuid(),
  exclude: z.array(z.string().max(100)).max(20).default([]),
  region: z.string().max(40).optional(),
});
