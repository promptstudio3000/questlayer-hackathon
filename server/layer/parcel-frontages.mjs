// Fictional local plot holders. Derive repeatable Gotchi handles from the parcel
// identifier so reordering the atlas or starting another session keeps the sign.
const first = [
  "Fenn",
  "Luma",
  "Boba",
  "Kiki",
  "Mica",
  "Pip",
  "Rumi",
  "Taffy",
  "Zuzu",
  "Nori",
  "Mochi",
  "Oona",
  "Pogo",
];
const last = [
  "Ghast",
  "Boba",
  "Mint",
  "Glint",
  "Fren",
  "Ripple",
  "Fuzz",
  "Spindle",
  "Wisp",
  "Glimmer",
  "Sprocket",
];
const sides = {
  "pump-estate": "east",
  "smith-court": "east",
  "cistern-court": "west",
  "potter-court": "south",
  "altar-yard": "east",
};
export function plotFrontage(lot) {
  let hash = 2166136261;
  for (const c of lot.id)
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  const owner =
    first[hash % first.length] +
    last[Math.floor(hash / first.length) % last.length];
  const side = sides[lot.id] ?? "south";
  const middle =
    lot.use === "works"
      ? 31
      : (side === "west" || side === "east" ? lot.depth : lot.width) / 2;
  const x =
    side === "west"
      ? lot.x + 0.4
      : side === "east"
        ? lot.x + lot.width - 0.4
        : lot.x + middle;
  const z = side === "south" ? lot.z + lot.depth - 0.4 : lot.z + middle;
  return { owner, side, middle, x, z };
}
