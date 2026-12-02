# Närmaste tågvideo till rundans stad

## Mål
I stället för att välja video efter världsdel spelas den video som är filmad närmast rundans stad, mätt fågelvägen. Till exempel får Barcelona den tyska filmen och Kairo den serbiska. Spelarna får fortfarande inte veta vilken stad eller vilken plats det gäller.

## Videorna och var de är filmade
| Video | Ungefärlig plats |
|---|---|
| Bergensbanen (Norge) | 60.6, 7.5 |
| Kassel–Fulda (Tyskland) | 50.9, 9.6 |
| Belgrad (Serbien) | 44.8, 20.5 |
| Shinano (Japan) | 35.8, 137.7 |
| Chicago (USA) | 41.9, −87.7 |
| Corcovado (Rio, Brasilien) | −22.95, −43.2 |
| Kapitilinjen (Nya Zeeland) | −40.9, 175.0 |

## Beteende
- Varje runda räknar ut avståndet från stadens koordinater till varje video och väljer den närmaste.
- Saknar staden koordinater spelas Bergensbanen som idag.
- Bara värdskärmen frågar, och svaret är bara videons namn.

## Tekniska detaljer
- Ny SQL-funktion `nb_nearest_video(lat, lng)` med de sju videopunkterna och haversine-avstånd. `nb_trip_region` byts mot `nb_trip_video(p_code, p_secret)`, som kontrollerar värdnyckeln med `check_host` och returnerar videonyckeln (`norway`, `central`, `east`, `asia`, `northamerica`, `southamerica`, `oceania`). Den gamla funktionen lämnas orörd men används inte längre.
- `src/lib/game/trainRegion.ts` ersätts av `trainVideo.ts` med samma punkter och `nearestVideo(lat, lng)`. Den speglar SQL-funktionen, och Vitest-testerna byts till närmaste-video-fall, till exempel Bergen → norway, Paris → central, Kairo → east, Delhi → asia, Mexico City → northamerica, Kapstaden → southamerica och Sydney → oceania.
- `trainVideos.ts` nycklas per video i stället för region. `TrainVideoBackdrop` och `HostScreen` använder den nya nyckeln.
- AGENTS.md uppdateras: videon väljs efter närmaste inspelningsplats.
