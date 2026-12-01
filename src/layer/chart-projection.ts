import {
  atlasRegions,
  EQUATOR_Z,
  frontierBiome,
  regionAt,
  SOUTH_CAMP,
} from "../../server/layer/gotchiverse-world.mjs";

import { inWindcut } from "../../server/layer/windcut-reach.mjs";

const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, n));
/** The Day half mirrors the Night half, so a place there is charted at its Night twin. */
const charted = (z: number) => (z >= EQUATOR_Z ? 2 * EQUATOR_Z - z : z);
export function northPercent(x: number, z: number) {
  z = charted(z);
  return {
    x: (x / 4096 + 0.32) * 100,
    y: z < 64 ? ((z + 3936) / 4000) * 89 : 89 + ((z - 64) / 96) * 11,
  };
}
export function chartPoint(x: number, z: number, south: boolean) {
  if (south) {
    // The expedition is a private inset. The camp and its bay stay fixed as the explorer moves.
    const px = 51 + (x - SOUTH_CAMP.x) * 0.8,
      py = 121 + (z - SOUTH_CAMP.z) * 0.3;
    return {
      x: clamp(px, 5, 155),
      y: clamp(py, 111, 145),
      outside: px < 5 || px > 155 || py < 111 || py > 145,
    };
  }
  const p = northPercent(x, z);
  return {
    x: clamp(6 + p.x * 1.48, 5, 155),
    y: clamp(4 + p.y * 0.96, 4, 103),
    outside: p.x < 0 || p.x > 100 || p.y < 0,
  };
}
export function chartRegion(
  x: number,
  z: number,
  south: boolean,
  seed: number,
) {
  if (south) return frontierBiome(seed).name;
  if (chartPoint(x, z, false).outside) return "Beyond the chart";
  z = charted(z);
  if (inWindcut(x,z)) return "Windcut Reach";
  const actual = regionAt(x, z);
  if (actual) return actual.name;
  // Unnamed corridors between authored rectangles belong to the wider Grid.
  return "The Grid";
}
export const chartLandmarks = [
  "the-citaadel",
  "defi-desert",
  "laughing-peaks",
  "daark-forest",
  "poly-lakes",
  "mount-oomf",
  "the-aarena",
].map((id) => atlasRegions.find((r) => r.id === id)!);
