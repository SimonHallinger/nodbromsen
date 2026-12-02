# Kartresa till rundans stad (ersätter tågvideon)

## Mål
Under en runda visar storskärmen en satellitkarta från Google Maps som långsamt flyger från en punkt utanför staden in mot stadens mitt. Kameran når centrum när sista ledtråden visas, och vid facit stannar den över destinationen.

## Val av teknik
Google Maps (satellitbild, svagt lutad vy) i stället för Google Earth-liknande 3D. Skälet är att värdens webbläsare tidigare inte kunde visa 3D (WebGL saknades), och en vanlig satellitkarta fungerar även där. 3D-läget finns under Optionella idéer.

## Upplevelse
- Start: ca 25–40 km utanför staden från ett slumpat håll, ingen text, inga etiketter, inga kartknappar.
- Ledtråd 1–5: kameran rör sig mjukt närmare och zoomar in steg för steg. Rörelsen följer rundans klocka och pausar när spelet pausas eller ett lag har dragit nödbromsen.
- Sista ledtråden: kameran är över stadens mitt.
- Facit: stadens namn visas och kameran zoomar ut lite för överblick.
- Om kartan inte kan laddas visas dagens tågvideo som reserv.

## Steg
1. Koppla Google Maps (kort i chatten, "Managed by Lovable" – ingen egen nyckel behövs).
2. Ny kartkomponent för värdskärmen som laddar kartan med satellitbild utan etiketter, POI eller kontroller.
3. Startpunkt räknas ut från stadens koordinater (finns redan på rundans fråga) med slumpad riktning och fast avstånd.
4. Koordinaterna lämnas bara ut till värdens skärm via en värdskyddad hämtning, så spelarna inte kan se vart resan går.
5. HostScreen visar kartan i stället för tågvideon under rundan; tågvideon behålls som reserv.
6. Uppdatera projektreglerna om bakgrunden.

## Tekniska detaljer
- Maps JavaScript API laddas asynkront med browser-nyckeln (`VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY`), `loading=async`, callback och tracking-`channel`.
- `mapTypeId: "satellite"`, `disableDefaultUI`, `clickableIcons: false`, `keyboardShortcuts: false`, `gestureHandling: "none"`, inga etiketter (satellit utan hybrid).
- Kamera: `map.moveCamera({ center, zoom, heading })` i `requestAnimationFrame`, interpolerad med easing från startpunkt (zoom ~10) till centrum (zoom ~14) utifrån `(clue_index + andel av clue-tid)/5`.
- Startpunkt: `turf`-fri destinationsberäkning (bäring + avstånd på sfär) i en liten hjälpfunktion med Vitest-test.
- Koordinater: ny SECURITY DEFINER-RPC `nb_trip_coords(p_secret)` som returnerar lat/lng för aktuell runda endast med giltig host_secret.
- Kart-rendering och live-anrop kan inte testas i sandlådan; behöver provas på den publicerade sidan.
- Ingen kostnad per kartvisning tas via servern; kartan laddas direkt i värdens webbläsare, en gång per spel.

## Optionella idéer
- Google Earth-liknande 3D (fotorealistiska 3D-tiles via `Map3DElement`) med flygning in i staden; kräver att värdens dator klarar 3D.
- Riktig tågrutt från Routes API (kräver serverhämtning och cache).
- Street View-promenad mot centrum (`StreetViewPanorama`, hoppar mellan bilder längs vägen). Avråds som standard: skyltar och butiksnamn avslöjar staden direkt, rörelsen blir hackig och täckningen saknas i många länder. Kan funka som kort klipp vid facit.
