import type { ImageSourcePropType } from "react-native";
import type { GuideKey } from "./catalog";
import { guideArtwork } from "./illustration";

// Keep these literal imports so the Android update can include both offline
// pictures. Resolve only the current lift, in the catalog's "from, to" order.
type Pair = readonly [ImageSourcePropType, ImageSourcePropType];
const guideImages: Partial<Record<GuideKey, () => Pair>> = {
  squat: () => [
    require("../../assets/guides/squat-stand.webp"),
    require("../../assets/guides/squat-lower.webp"),
  ],
  bench: () => [
    require("../../assets/guides/bench-over-chest.webp"),
    require("../../assets/guides/bench-lower.webp"),
  ],
  ohp: () => [
    require("../../assets/guides/overhead-press-rack.webp"),
    require("../../assets/guides/overhead-press-top.webp"),
  ],
  bb_rows: () => [
    require("../../assets/guides/barbell-row-hang.webp"),
    require("../../assets/guides/barbell-row-pull.webp"),
  ],
  deadlift: () => [
    require("../../assets/guides/deadlift-set.webp"),
    require("../../assets/guides/deadlift-stand.webp"),
  ],
};

export function guidePanels(id: GuideKey, imageError = false) {
  const load = guideImages[id];
  return load && !imageError ? { pictures: load() } : { drawings: guideArtwork(id) };
}
