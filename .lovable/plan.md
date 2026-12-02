# Kartresa mot staden + pekspel mellan rundorna

## 1. Kartresa på storskärmen (svar på frågan: ja, det går)
Google kan inte leverera en färdig timelapse-video längs en sträcka, men vi kan bygga samma känsla: en satellitkarta där kameran glider längs den riktiga rutten från en startplats i närheten mot resmålet.

- Värden anger startplats i setup (samma fält som pekspelet använder, se nedan).
- När rundan startar hämtas rutten (tåg om det finns, annars väg, annars rak linje) och sparas så den bara hämtas en gång per resmål.
- Kartan ersätter tågvideon bakom frågesporten under rundan. Varje ny ledtråd för kameran ett steg närmare; vid sista ledtråden når den stadens utkant och vid "Visa svaret" zoomar den ut och visar stadens namn.
- Innan facit visas: inga ortnamn, etiketter eller kontroller på kartan, och kameran stannar en bit utanför staden så att den inte avslöjar svaret för tidigt.
- Tågvideon finns kvar som reserv om kartan inte kan laddas.

Kräver att Google Maps ansluts till projektet (Lovable-hanterad nyckel, ingen egen behövs). Tidigare kunde anslutningen inte skapas härifrån; jag visar anslutningskortet först i bygget. Kartans utseende kan inte testas här, så ni behöver prova den på den publicerade sidan.

## 2. Pekspel mellan rundorna (Lucas)
- Setup får fältet "Var är ni?" (stad, med förslag när man skriver). Standard: Göteborg.
- Efter facit i en runda körs en kort pekrunda innan ställningen: alla lag pekar med mobilen mot rundans stad.
  - Runda 1: från startplatsen till rundans resmål.
  - Runda 2 och framåt: från förra rundans stad till den nya rundans stad (kedjeresa).
- Pekpoängen läggs till lagets totala poäng i frågesporten. Värden kan stänga av pekrundorna i setup.
- Storskärmen visar globen med lagens pilar och den gyllene rätta banan, precis som i Peka på staden.

## Tekniska detaljer
- Ruttcache: tabell `train_routes` (nyckel origin+destination, GeoJSON) utan anon-åtkomst; servern hämtar Routes API `computeRoutes` (TRANSIT/RAIL, fallback DRIVE, sedan rak linje) via connector-gatewayen i en server-route som verifierar host_secret. Ingen Supabase edge function och ingen Mapbox (projektets kartregel: Google Maps).
- Rutten trimmas till sista ~150 km på servern; klienten får bara linjen, och slutpunkten exponeras inte före `arrive` (sista 3–5 km kapas tills facit).
- Karta: Maps JavaScript (satellit, `disableDefaultUI`, etiketter av, `clickableIcons:false`), tilt/heading-animation med lerp; progress = clue_index/5. Lazy-laddad, `ssr:false`-gräns.
- Setupens platssök: autocomplete via skyddad server-route (Places API New), debounce 300 ms; koordinater sparas i `rooms` (origin_name/lat/lng) via `nb_save_setup`.
- Pekrunda: ny fas `point` i `rooms`, tabell `brake_point_guesses`, RPC:er `nb_point_start`, `nb_point_guess`, `nb_point_reveal` som återanvänder `pt_bearing/pt_points`; poäng in i teams.score. Mobilen återanvänder Radar/useCompass; värdskärmen GlobeBoundary/Globe/Globe2D med `origin`.
- Kostnad: ett rutt-anrop per resmål (cachat) plus platssök i setup; inga anrop per spelare.
- Tester: vitest för kedjans startpunkt och poängtillägg.
