// The client and the native position validator evaluate the same patrol in wall-clock time.
import { fieldSites } from "./gotchiverse-world.mjs";
const patrols = [
  [
    "roamer1",
    "gate",
    "Tread",
    "A rolling shell turns its single eye toward the gate.",
  ],
  [
    "roamer2",
    "vent1",
    "Dire Tire",
    "Short spikes leave paired tracks beside the workshop.",
  ],
];
export function fieldPatrol(seed, south, timeSeconds) {
  const sites = fieldSites(seed, south);
  return patrols.map(([id, anchor, name, description], i) => {
    const p = sites.find((s) => s.id === anchor);
    const phase =
      (((timeSeconds / (i ? 16 : 12) + (seed % 11) / 11 + i * 0.35) % 1) + 1) %
      1;
    const along = 4 * (1 - Math.abs(phase * 2 - 1));
    return {
      id,
      kind: "roamer",
      name,
      description,
      x: p.x - 2 + along,
      z: p.z + 2,
    };
  });
}
