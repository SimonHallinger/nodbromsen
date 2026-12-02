# Tågvideor per världsdel

## Mål
Storskärmen spelar en tågvideo från förarhytten som passar rundans resmål. En resa till Japan får till exempel ett japanskt tåg och en resa till Italien ett sydeuropeiskt landskap. Dagens video från Bergensbanen blir standard för Norden och används som reserv.

## Regioner och videor
Varje region får en tyst, beskuren förarhyttsfilm på 1–2 minuter som loopar, med samma ton som dagens video:

| Region | Typ av miljö |
|---|---|
| Norden | Bergensbanen (finns redan) |
| Väst-/Centraleuropa | Alper eller landsbygd (Schweiz, Österrike, Tyskland) |
| Sydeuropa/Medelhavet | Italien, Spanien eller Portugal |
| Östeuropa | Polen, Tjeckien eller Baltikum |
| Asien | Japan, Indien eller Kina |
| Nordamerika | USA eller Kanada |
| Sydamerika | Anderna eller Brasilien |
| Afrika & Mellanöstern | Marocko, Sydafrika eller Turkiet |
| Oceanien | Australien eller Nya Zeeland |

Bara filmer med fri licens (Wikimedia Commons, CC BY/CC BY-SA eller public domain) tas med. Varje film får en egen rad för upphovsperson och licens i hörnet, precis som idag. Saknas en lämplig fri film för en region används närmaste region eller Bergensbanen. Jag rapporterar i så fall vilka regioner som fick reserv.

## Val av video
- Regionen räknas ut från stadens koordinater, som rundorna redan har.
- Bara värdskärmen får veta regionen, och bara för pågående runda, så spelarna inte kan läsa ut svaret.
- Saknar staden koordinater spelas Bergensbanen.
- Nästa rundas video laddas i förväg så att den startar direkt.

## Att tänka på
Videon avslöjar ungefär vilken världsdel resan går till redan från första ledtråden. Det gör spelet något lättare, men det är så funktionen var tänkt.

## Tekniska detaljer
- Ladda ner kandidater från Wikimedia Commons i /tmp, klipp ut och beskär till 16:9, ta bort ljud och komprimera med ffmpeg (H.264, ~720p, ~6–10 MB). Ladda upp med `lovable-assets` som `train-cab-<region>.mp4.asset.json` plus en poster-jpg.
- `src/lib/game/trainRegion.ts`: `regionFor(lat, lng)` med enkla lat/lng-rutor, plus en Vitest-test per region med kända städer (Tokyo → asien, Rom → syd, Lima → sydamerika osv.).
- `src/components/train/trainVideos.ts`: karta region → { video, poster, attribution, licenseUrl }.
- `TrainVideoBackdrop` tar en `region`-prop och byter `src`. Bakgrunden förblir ljudlös, och reglerna för paus och reducerad rörelse gäller som förut.
- Ny SECURITY DEFINER-RPC `nb_trip_region(p_secret)`: returnerar bara regionnamnet (inte koordinater) för aktuell runda efter host_secret-kontroll. Värdskärmen hämtar den vid ny runda.
- AGENTS.md: regeln om tågvideon uppdateras till flera regionvideor med licensrad.

## Optionella idéer
- Flera videor per region som slumpas, så att det blir variation när samma region kommer igen.
