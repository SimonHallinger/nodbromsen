# Peka på staden – nytt spelläge

Ett separat läge vid sidan av tågfrågesporten. Spelarna står i Göteborg och pekar med mobilen åt det håll de tror att en stad ligger. Värdskärmen visar en 3D-glob där pilar från Göteborg sträcker sig ut över jorden.

## Sidor
- Startsidan får två val: "Frågesport på räls" (som idag) och "Peka på staden".
- `/peka/host/:code` – storskärm: QR-kod och lobby, därefter stadens namn, nedräkning och globen.
- `/peka/play/:code` – mobil: lagnamn, knapp för att slå på kompassen och sedan en stor "Peka & lås"-knapp.

## Spelflöde
1. **Lobby:** QR-kod (pekar på den publicerade sidan, som idag), rumskod, lista "Med i spelet", väljare för antal rundor (5/8/12) och sekunder per runda (10/15/20), knappen "Starta".
2. **Runda:** Storskärmen visar stort "Peka mot: Tokyo". Mobilen visar en kompassnål som följer telefonen. Spelaren håller mobilen plant, riktar toppen mot staden och trycker "Lås". Den som inte låser får automatiskt den riktning mobilen har när tiden tar slut.
3. **Avslöjande:** Globen snurrar till Göteborg. En guldpil visar den rätta riktningen (storcirkelbågen till staden), och varje spelares pil i lagets färg skjuts ut längs sin riktning. Varje pil får en etikett med namn och felvinkel, till exempel "Rälsrövarna 12°".
4. **Poäng:** 0° fel ger 100 p och poängen sjunker linjärt till 0 p vid 90° fel. Avrundas till heltal. Mobilen visar "12° fel – 87 p" och sin placering.
5. **Ställning och final:** samma upplägg som tågläget, med "Nästa runda", "Vinnare" och "Nytt spel".

## Mobilens kompass
- Riktningen beräknas från telefonens kompass (på iPhone kräver det ett tryck på "Slå på kompassen", eftersom Safari frågar om lov).
- Om telefonen saknar kompass eller spelaren nekar visas en vridbar ratt i stället, så att alla kan vara med.
- Ett tips visas: "Håll mobilen plant och håll dig borta från metall."

## Städer
Cirka 40 inbyggda städer över hela världen, till exempel New York, Tokyo, Kapstaden, Sydney, Rio de Janeiro, Kairo, Reykjavik och Kiruna, med koordinater. Varje runda dras slumpmässigt utan upprepning.

## Tekniska detaljer
- Nya tabeller: `point_rooms` (code, phase, round_index, round_count, round_seconds, round_ends_at, city_order), `point_teams` och `point_guesses` (team_id, round_index, heading, unik per lag och runda). Den hemliga värdnyckeln och lagnycklarna ligger i tabeller utan anon-åtkomst, precis som i tågläget. Realtime på rum, lag och gissningar.
- `point_cities` (namn, lat, lng) läses bara via RPC. Stadens namn visas när rundan startar, eftersom alla ska se det.
- RPC:er (security definer): värd – `pt_create_room`, `pt_settings`, `pt_remove_team`, `pt_start`, `pt_reveal`, `pt_next`, `pt_new_game`; lag – `pt_join`, `pt_guess(heading)`. `pt_reveal` beräknar bäring från Göteborg (57.7089, 11.9746) med storcirkelformeln och sparar fel och poäng i SQL. `src/lib/point/scoring.ts` speglar beräkningen, och ett vitest-test kontrollerar den (till exempel att New York ligger på cirka 295° och att 45° fel ger 50 p).
- Värdens webbläsare driver klockan och anropar `pt_reveal` när tiden är slut eller när alla lag har låst.
- Mobilen använder `deviceorientationabsolute`, eller `webkitCompassHeading` på iOS, med utjämning. Värdet skickas bara när spelaren låser.
- Globen: `three` + `@react-three/fiber` + `@react-three/drei`, på en route med `ssr: false`. Jordtextur från en lokal CC0-bild, bågar som `QuadraticBezier`-linjer som växer fram och kameran animeras till Göteborg. En spelares pil följer storcirkeln i spelarens riktning, med samma längd som avståndet till staden.
- Filer: `src/lib/point/*`, `src/components/point/Globe.tsx`, `PointHost.tsx`, `PointPlay.tsx`, samt routes under `src/routes/peka.*`.
