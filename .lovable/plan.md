# Globen i hologramstil

Globen på värdskärmen får samma utseende som referensbilden. När en runda är klar spelas en animation med pilar från Göteborg, och den sökta staden markeras tydligt.

## Utseende
- Mörkblå, nästan svart rymdbakgrund med svaga stjärnor.
- Haven är djupt mörkblå. Kontinenterna är gråblå med en lätt molnig struktur som ritas fram i koden, alltså utan bildfiler.
- Kustlinjerna lyser i cyan med ett mjukt glöd, precis som på bilden.
- En ljusblå atmosfär lyser runt jordens kant och är starkast i ytterkanten.
- Två till tre tunna, genomskinliga banringar ligger snett runt globen, och under den syns en svag prickcirkel.
- Pilarna blir höga orangea bågar med en ljusare spets och små etikettskyltar i bildens stil: mörk ruta, ljus kant och text.

## Animation när rundan är klar
1. Globen vrider sig mjukt så att Göteborg kommer i fokus.
2. Från Göteborg växer en båge ut för varje lag, i den riktning lagets telefon pekade och i lagets färg, en i taget.
3. När bågen nått fram tänds lagets skylt, till exempel "Rälsrövarna 12°".
4. Sist växer en guldorange båge fram till rätt stad.

## Den sökta platsen
- Staden markeras med en lysande prick och en pulserande ring som vidgas och tonar bort i en slinga.
- En skylt med stadens namn står vid markeringen.
- Markeringen syns redan när rundan startar, så att globen kan vridas mot rätt område. Pilarna visas först när rundan är klar.
  - Alternativet är att visa staden först vid avslöjandet.

## Tekniska detaljer
- Allt ändras i `src/components/point/Globe.tsx`. Spellogik och poäng ändras inte.
- Texturen ritas på en canvas från `public/land.json`. Kontinenterna fylls med brus. Kustlinjerna ritas i två lager: ett brett med låg alfa för glöd och ett tunt i ljus cyan. Med `emissiveMap` lyser kustlinjerna också på nattsidan.
- Atmosfären blir en fresnel-shader (`ShaderMaterial`, additiv, `BackSide`) på en något större sfär.
- Banringarna byggs av `RingGeometry`/`Line` med låg opacitet. De lutar och roterar långsamt.
- Bågarna behåller den nuvarande storcirkelbanan, men höjden ökar till cirka 0,25 + vinkel × 0,2. De ritas fram med `setDrawRange` och får additiv blandning.
- Kameran gör en `useFrame`-lerp mot Göteborgs riktning när `target` sätts, och autorotate pausas under animationen.
- Reservbilden för datorer utan 3D (`GlobeBoundary`) behålls.
