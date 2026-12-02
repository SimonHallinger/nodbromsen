import type { TrainRegion } from "@/lib/game/trainRegion";
import norway from "@/assets/train-cab-norway.mp4.asset.json";
import norwayPoster from "@/assets/train-cab-norway.jpg.asset.json";
import central from "@/assets/train-cab-central.mp4.asset.json";
import centralPoster from "@/assets/train-cab-central.jpg.asset.json";
import east from "@/assets/train-cab-east.mp4.asset.json";
import eastPoster from "@/assets/train-cab-east.jpg.asset.json";
import asia from "@/assets/train-cab-asia.mp4.asset.json";
import asiaPoster from "@/assets/train-cab-asia.jpg.asset.json";
import na from "@/assets/train-cab-northamerica.mp4.asset.json";
import naPoster from "@/assets/train-cab-northamerica.jpg.asset.json";
import sa from "@/assets/train-cab-southamerica.mp4.asset.json";
import saPoster from "@/assets/train-cab-southamerica.jpg.asset.json";
import oceania from "@/assets/train-cab-oceania.mp4.asset.json";
import oceaniaPoster from "@/assets/train-cab-oceania.jpg.asset.json";

export type TrainVideo = { video: string; poster: string; credit: string; license: string; licenseUrl: string };

// Visible credit names author + licence only, never the place (it would give away the answer).
const V = {
  norway: { video: norway.url, poster: norwayPoster.url, credit: "NRK", license: "CC BY-SA 3.0 NO", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/no/" },
  central: { video: central.url, poster: centralPoster.url, credit: "IC-Lokführer", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  east: { video: east.url, poster: eastPoster.url, credit: "European Train Driver", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" },
  asia: { video: asia.url, poster: asiaPoster.url, credit: "タケの鉄道ログ", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" },
  northamerica: { video: na.url, poster: naPoster.url, credit: "RailfansOfficial", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" },
  southamerica: { video: sa.url, poster: saPoster.url, credit: "Geogast", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" },
  oceania: { video: oceania.url, poster: oceaniaPoster.url, credit: "Panamitsu", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
} satisfies Record<string, TrainVideo>;

// No free cab-ride footage found for southern Europe or Africa/Middle East: nearest look-alike is used.
export const TRAIN_VIDEOS: Record<TrainRegion, TrainVideo> = {
  nordic: V.norway,
  central: V.central,
  south: V.central,
  east: V.east,
  asia: V.asia,
  northamerica: V.northamerica,
  southamerica: V.southamerica,
  africa: V.southamerica,
  oceania: V.oceania,
};
