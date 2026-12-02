# Nödbromsen – frågesport för storskärm + mobiler

Ett eget koncept där lag gissar ett hemligt resmål under en tågresa. All text i appen är på svenska. Inga namn, loggor, musik eller grafik från befintliga TV-program.

## Sidor
- `/` – startsida med "Skapa spel" (skapar ett rum med en 4-bokstavskod och går till /host/:code) och "Gå med med kod" (går till /play/:code).
- `/host/:code` – storskärm i 16:9 med tågfönstret i bakgrunden och spelets lager ovanpå.
- `/play/:code` – mobilen: lagnamn, nödbroms, svar, resultat och placering. Ansluter igen automatiskt efter omladdning.

## Spelflöde
1. **Lobby:** QR-kod på vit bricka, URL:en i monospace, rumskoden, listan "Ombord" som uppdateras live (med ×-knapp för att ta bort lag), väljare för "Resor" (3/5/8/12) och "Sekunder per ledtråd" (20/30/45/60), samt den röda knappen "Avgång". Tåget står still vid skylten "Nödbromsen C" i skymning.
2. **Resa:** 5 ledtrådar värda 10/8/6/4/2 poäng. Den aktuella visas stort med en gul poängsiffra, de tidigare ligger kvar dovare ovanför och en gul tidsstapel krymper.
3. **Nödbroms:** laget låses på aktuell poäng och skriver sitt svar. Mobilen visar sedan biljettkortet med stämpeln LÅST. På storskärmen: bromsgnissel, röd blinkning, skakning, toasten "Nödbroms!" och lagets chip blir rött.
4. **Ankomst:** svaren rättas automatiskt med en viss tolerans för stavfel. Stationsskylten glider in och stannar mitt i bild. Värden kan klicka på en rad för att växla mellan rätt och fel.
5. **Poängställning:** växande staplar i lagens färger och knappen "Nästa resa". Efter sista resan visas "Slutstation" och "<Lag> vinner!" med guldkant. "Nytt spel" behåller lagen och nollställer poängen.

Värdkontroller: en glasrad med Pausa/Fortsätt (mellanslag), Nästa ledtråd (→), Framme och Helskärm (F). Under resan döljs den efter 3 s utan musrörelse.

## Tågfönstret
Ritas i canvas: mörk fönsterram, spegling i glaset och sju parallaxlager (moln, berg, kullar, skog med röda stugor, närmre träd, banvall och kontaktledningsstolpar). Terrängen genereras med brus och upprepas aldrig. Fysiken styr marschfart, nödbroms, paus och ankomst, med perrongen placerad exakt där tåget stannar. Tiden på dygnet byts för varje resa: dag, gyllene timme, gryning, skymning och natt med stjärnor och tända fönster. Kameran gungar och stöter till vid varje rälsskarv.

## Frågor
Tabellen skapas nu. Frågorna du skickar i nästa meddelande läggs in direkt efter. Tills dess finns 5 provfrågor så att spelet går att testa.

## Tekniska detaljer
- Lovable Cloud aktiveras. Tabellerna `rooms`, `teams`, `brakes` och `questions` skapas enligt specen, med UNIK (team_id, trip_index) och Realtime på rooms, teams och brakes.
- RLS är på: alla får läsa, men ingen klient skriver direkt. Läsningen av `rooms` sker via en vy utan `host_secret`, och lagens `token` exponeras inte heller (läsbara vyer, eller kolumn-grants).
- RPC-funktioner (security definer):
  - Värd (kräver host_secret): `create_room`, `set_settings`, `remove_team`, `start_game`, `next_clue`, `pause`, `resume`, `arrive` (rättar på servern), `toggle_correct`, `show_scores`, `next_trip`, `new_game`.
  - Lag (kräver token): `join_room` (unikt namn med " 2"-suffix, nästa lediga färg, max 12 lag), `brake` (atomisk med radlås: poäng, last_brake.seq+1, +3,5 s på clue_ends_at), `answer` (max 60 tecken).
- Rättningen (normalisering + Levenshtein med 0/1/2 efter ordlängd) görs i SQL vid ankomst och täcks av ett vitest-test av samma logik i TS.
- Värdens klient driver klockan och anropar `next_clue` när tiden gått ut, och `arrive` efter sista ledtråden eller när alla lag har svarat (+3 s).
- Paketet `qrcode.react`. Bromsgnisslet syntetiseras med Web Audio, så inga ljudfiler behövs.
- Filer: `src/lib/game/*` (rpc, normalize, typer), `src/components/train/TrainWindow.tsx` (canvasmotor), samt komponenter för host och play.
