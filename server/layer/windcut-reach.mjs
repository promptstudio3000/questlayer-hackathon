// Windcut Reach follows the permanent north shore east of the Citaadel's Tide Gate.
export const windcutPath = Object.freeze(
  [
    [12.5, 65.5],
    [12.5, 89.5],
    [34.5, 89.5],
    [45.5, 93.5],
    [61.5, 92.5],
    [70.5, 96.5],
    [77.5, 104.5],
    [84.5, 106.5],
    [91.5, 103.5],
    [96.5, 101.5],
  ].map(([x, z]) => Object.freeze({ x, z })),
);

export const windcutSites = Object.freeze(
  [
    {
      id: "windcut-survey",
      kind: "windcut",
      name: "Saltprint Camp",
      description:
        "A field table stands beside a deep groove in the pale shore.",
      ...windcutPath[4],
      y: 15,
    },
    {
      id: "windcut-arch",
      kind: "windcut",
      name: "The Split Arch",
      description:
        "Two salt pillars meet over a wheeled machine caught in the shale.",
      ...windcutPath.at(-1),
      y: 15,
    },
  ].map(Object.freeze),
);

const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const smooth = (n) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
function distanceToPath(x, z) {
  let closest = Infinity;
  for (let i = 3; i < windcutPath.length; i++) {
    const a = windcutPath[i - 1],
      b = windcutPath[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const along = clamp(
      ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz),
    );
    closest = Math.min(
      closest,
      Math.hypot(x - a.x - along * dx, z - a.z - along * dz),
    );
  }
  return closest;
}
export const inWindcut = (x, z) => x >= 34 && x <= 134 && z >= 69 && z <= 138;

// The inlet cuts below sea level and fills with real voxel water. The coast
// road crosses it on a narrow timber causeway between the two survey stops.
export function windcutSurface(x, z, original, B) {
  if (!inWindcut(x, z)) return original;
  const edge = Math.min(
    (x - 34) / 8,
    (134 - x) / 10,
    (z - 69) / 7,
    (138 - z) / 8,
  );
  const blend = smooth(edge);
  const inland = smooth((108 - z) / 16);
  const bank = x + z * 0.24;
  const shelves = 13 + inland * 4 + Math.sin(bank * 0.19) * 0.65;
  const escarpment = 7 * smooth((88 - z) / 10) * smooth((x - 54) / 14);
  const channelX = 79 + Math.sin((z - 81) * 0.095) * 6;
  const creekWidth = 2.3 + smooth((z - 96) / 20) * 3;
  const water = Math.abs(x - channelX);
  const shore = smooth((z - 117 - Math.sin(x * 0.09) * 4) / 12);
  let height = shelves + escarpment;
  height += (8 - height) * shore;
  const estuary =
    smooth((z - 86) / 8) * (1 - smooth((water - creekWidth) / 4.5));
  height += (8.5 - height) * estuary;
  const dist = distanceToPath(x + 0.5, z + 0.5);
  height += (14 - height) * (1 - smooth((dist - 2.3) / 4.7));
  const joined = original.height + (height - original.height) * blend;
  const h = Math.round(14 + (joined - 14) * smooth((dist - 1.85) / 3.1));
  let top = original.top;
  if (blend > 0.45) {
    if (dist < 1.85 && z > 99 && water < creekWidth + 3.2) top = B.plank;
    else if (dist < 2.5) top = B.sand;
    else if (h <= 11) top = B.mud;
    else if (h > 19) top = B.shale;
    else if (h >= 16 && Math.floor((x + z * 0.9) / 11) % 3 === 0) top = B.ochre;
    else top = B.sand;
  }
  return { height: h, biome: h < 12 ? "wetland" : "crag", top };
}
