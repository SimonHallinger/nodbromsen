# AI fyller i alla städer och ledtrådar från start

## Mål
När värden öppnar förberedelsesidan är varje runda redan ifylld med en AI-vald stad och fem ledtrådar. Värden behöver inte skriva något, men kan fortfarande ändra allt.

## Så fungerar det för värden
- Sidan öppnas och visar "AI väljer städer och skriver ledtrådar…" medan rundorna fylls i en i taget.
- Varje runda får en egen stad, och ingen stad upprepas i samma spel.
- Per runda finns knappen "Ny stad" (AI väljer en annan stad och skriver nya ledtrådar) och den befintliga knappen "Nya AI-förslag" (nya ledtrådar för samma stad).
- Om värden skriver en egen stad skapas ledtrådar automatiskt, som i dag.
- Om värden ökar antalet rundor fylls bara de nya rundorna i automatiskt. Ändrade rundor skrivs aldrig över.
- Allt som AI har fyllt i sparas direkt, så det finns kvar om sidan laddas om.
- Om AI misslyckas visas ett fel för den rundan med knappen "Försök igen". Spelet kan ändå öppnas: tomma rundor får en stad från frågebanken.

## Tekniska detaljer
- En ny serverändpunkt, `POST /api/public/setup-suggestions`, tar emot `{ code, secret, count, exclude[] }`. Den kontrollerar värdens nyckel med `check_host`, gör ett anrop via Gateway SDK och strömmar fram en rad i taget med `{ index, city, clues[5] }`. Svaret följer ett strikt JSON-schema med städer som skiljer sig från varandra och från `exclude`.
- Prompten är på svenska och bygger på kraven i den befintliga ändpunkten för ledtrådsförslag: ledtrådarna går från svår till lätt och har ingen poängrubrik. Vi uppmanar AI att välja städer som finns i stadslistan för pekrundan, så att pekrundor fungerar. Varje ledtråd rensas med `cleanSuggestedClue`.
- I `GameSetup` startar en automatisk generering en gång när sidan laddats och tomma rundor finns. Den använder en ref som spärr så att den inte körs om och aldrig försöker på nytt av sig själv. Den fyller bara rundor som har tom stad och tomma ledtrådar. Varje ifylld runda sparas med `nb_save_setup_rounds(p_open=false)`.
- "Ny stad" anropar samma ändpunkt med `count=1` och övriga rundors städer i `exclude`.
- Ingen databasändring behövs.
- AGENTS.md: regeln om AI-generering utökas med att setup fyller tomma rundor automatiskt en gång, och att redigerade rundor aldrig skrivs över.
