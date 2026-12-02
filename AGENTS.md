<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## På Spåret – project rules
- All game writes go through SECURITY DEFINER RPCs (host_secret / team token); clients never write tables directly. Why: no sign-in, so secrets gate access.
- host_secret, team tokens, answers and questions live in tables with no anon grants (room_secrets, team_tokens, brake_answers, questions); clues/answers are exposed only via get_trip/get_answers by phase. Why: prevents cheating via the public API.
- Answer grading runs in SQL (nb_norm/nb_is_correct); src/lib/game/normalize.ts mirrors it for tests — change both together.
- The host's browser drives the clue clock (calls next_clue/arrive); the server only stores clue_ends_at.
- Pending locked answers block next_clue and arrive in SQL, mirrored by src/lib/game/progression.ts for host controls and tests. Why: neither timer nor manual controls may reveal clues or answers before every locked team submits.
- MinimalBackdrop remains image-free; the quiz host uses TrainVideoBackdrop with silent, freely licensed cab-ride clips (src/components/train/trainVideos.ts); the clip filmed nearest the round's city is picked via host-only nb_trip_video; SQL nb_nearest_video is mirrored by src/lib/game/trainVideo.ts. Visible credits name author + licence, never the place. Why: video matches the destination without leaking the city to players. No sound plays when a team pulls the brake (user request).
- All UI copy is Swedish. The app name "På Spåret" was chosen by the user (non-commercial use, their call); never add logos, music or graphics from existing TV shows.
- Player QR/URL on preview hosts points to the published site (src/lib/game/publicUrl.ts). Why: preview requires Lovable sign-in.
- "Peka på staden" mode is separate: point_* tables + pt_* RPCs, src/lib/point, src/components/point, routes /peka/*. Why: independent game loop from the train quiz.
- Pointing score math lives in SQL (pt_bearing/pt_angle_diff/pt_points); src/lib/point/scoring.ts mirrors it for tests – change both together. Raw headings stay in point_guess_raw until pt_reveal.
- Globe (three/R3F) loads via React.lazy on an ssr:false route; earth texture is drawn from public/land.json (Natural Earth, public domain) on a canvas.
- Hosts without WebGL get src/components/point/Globe2D.tsx (canvas orthographic globe, same props/look as Globe.tsx); keep both in sync. Why: some host browsers cannot create a WebGL context.
- Point rounds store their origin in the room and grade from it in pt_reveal; journey.ts shares camera choreography, signed correction and award rules across screens. Why: chained rounds, both globe renderers and mobile results must agree without exposing raw guesses early.
- Point audio is synthesized and unlocked by user gestures; haptics are optional and never depend on the true bearing during play. Why: browser restrictions and feedback must not leak the answer.
- Theme switching lives in the root layout and uses semantic CSS tokens with a browser-local preference restored after hydration. Why: both game modes share the theme without SSR storage access or changing other players' preferences.
- The imported quiz question-bank snapshot lives in data/city-questions.json and is never imported by browser code or served publicly; import its destination/accept/clues into protected questions while retaining existing IDs. Why: the game must select questions through its existing RPCs without exposing the full answer bank or breaking room references; follow-up questions are not part of the current game loop.
- New quiz rooms stay joins_open=false until nb_save_setup opens the lobby; room-specific questions remain private and lead the round order, with remaining rounds drawn from the shared bank. Why: setup must not expose a join code or leak another host's custom destination.
- AI clue generation streams through a host-secret-verified server endpoint using the Gateway SDK and original Swedish geography prompts; never auto-retry a generation or overwrite edited clues. Setup auto-fills each empty round once from the shared bank (nb_bank_rounds), falling back to an AI-picked city + clues + coords (/api/public/city-suggestion), and never overwrites edited rounds. Why: keep secrets and AI costs server-side while protecting the host's edits.
- Quiz pointing rounds (arrival → point → point_reveal → scores) use quiz_point_guesses + nb_point_* RPCs and reuse pt_bearing/pt_points (scaled to 0–10); raw headings stay in quiz_point_raw until reveal. Origin is free text in setup (coords only when it matches point_cities, else the first point round is skipped); questions carry lat/lng. Why: pointing chains between quiz cities without leaking guesses or overweighting the quiz.
- Clue read-aloud uses ElevenLabs voice Daniel via host-secret-verified /api/public/tts (src/lib/game/speech.ts); only the host screen speaks. Why: keep the API key server-side and avoid others spending credits.
