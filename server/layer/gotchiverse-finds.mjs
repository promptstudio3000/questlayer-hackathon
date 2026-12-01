// Random finds of the Gotchiverse (pure and deterministic, shared by browser and
// server). Alchemica shards wash over the land with every tide; QGOLD coins fall
// once a day from the funded reward budget. The browser draws what this module
// lists and the server validates a pick-up against the very same list.
import { hash, column, SEA_LEVEL, BLOCK, styleAt, regionAt, EQUATOR_Z, nightFrameZ } from "./world.mjs";
import { atlasRegions, frontierBiome } from "./gotchiverse-world.mjs";

export const ALCHEMICA = Object.freeze(["fud", "fomo", "alpha", "kek"]);
export const ALCHEMICA_NAMES = Object.freeze({ fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" });
/** Offering weight and rarity: KEK is ten times scarcer than FUD. */
export const ALCHEMICA_WEIGHT = Object.freeze({ fud: 1, fomo: 2, alpha: 4, kek: 10 });
export const FIND_CELL = 48;
/** Shards return with a new tide every four hours. */
export const TIDE_MS = 4 * 3600_000;
export const tideOf = (nowMs) => Math.floor(nowMs / TIDE_MS);
/** The browser collects on touch; the server allows for latency and the drawn hillside. */
export const FIND_TOUCH = 2.1;
export const FIND_REACH = 10;
/** Each magnet level widens the touch in the browser; the server follows. */
export const MAGNET_REACH = 1.3;
/** Shard pick-ups per day by the explorer's tier. */
export const DAILY_FINDS = Object.freeze([0, 120, 200, 320]);

// Tier of every atlas region. Tier 1 is open to all; richer land asks for a stake.
const TIER = {
  "the-citaadel": 1, "great-portal": 1, "south-beach": 1, "north-beach": 1, "yield-fields": 1, "alpha-river-valley": 1,
  "phaantastic-grounds": 1, "poly-lakes": 1, "open-steppe": 1, "aalpha-lake": 1,
  "daark-forest": 2, "tree-of-fud": 2, "the-aarena": 2, "defi-desert": 2, "genesis-blocks": 2, "broken-line": 2, "caaverns": 2,
  "liquidator-ruins": 2, "rofl-reefs": 2, "maagma-springs": 2, "shelnot-pass": 2,
  "laughing-peaks": 3, "the-beyond": 3, "mount-oomf": 3, "the-infinity-cliffs": 3, "the-ranging-range": 3, "impassable-sea": 3,
};
const SOUTH_NAMES = { wetland: "Glasswater Fen", crag: "Ember Shelf", desert: "Signal Dunes", southwood: "Fathom Wood" };
export const WILDS = Object.freeze({ id: "the-wilds", name: "The Wilds", tier: 1, style: "meadow" });
/**
 * Zone under a column: atlas region in the north, frontier belt in the south.
 * realm: the local charted world, whose Day half mirrors the regions of the Night half.
 */
export function zoneAt(seed, x, z, realm = false) {
  if (realm && z >= EQUATOR_Z) return { ...zoneAt(seed, x, nightFrameZ(z)), half: "day" };
  if (z >= EQUATOR_Z) {
    const style = styleAt(seed, x, z), belt = Math.max(0, Math.floor((z - EQUATOR_Z) / 512));
    return { id: "south-" + style + "-" + belt, name: SOUTH_NAMES[style] ?? frontierBiome(seed).name, tier: belt === 0 ? 2 : 3, style, south: true };
  }
  const r = regionAt(x, z);
  return r ? { id: r.id, name: r.name, tier: TIER[r.id] ?? 1, style: r.biome } : WILDS;
}
export const zoneTiers = () => atlasRegions.map((r) => ({ id: r.id, name: r.name, tier: TIER[r.id] ?? 1, style: r.biome, x: r.x, z: r.z }));

// Which Alchemica a land favours: [fud, fomo, alpha, kek] out of 100.
const MIX = {
  wood: [70, 12, 10, 8], fire: [15, 65, 12, 8], water: [15, 12, 65, 8], weird: [20, 20, 20, 40], town: [40, 30, 20, 10], open: [48, 27, 17, 8],
};
const FAVOUR = {
  forest: MIX.wood, tree: MIX.wood, cave: MIX.wood, southwood: MIX.wood,
  dune: MIX.fire, antenna: MIX.fire, pyramid: MIX.fire, springs: MIX.fire, volcano: MIX.fire, ruins: MIX.fire, crag: MIX.fire, desert: MIX.fire,
  lake: MIX.water, river: MIX.water, beach: MIX.water, reef: MIX.water, sea: MIX.water, peak: MIX.water, pass: MIX.water, cliff: MIX.water, wetland: MIX.water,
  glade: MIX.weird, portal: MIX.weird, beyond: MIX.weird, arena: MIX.weird, city: MIX.town,
};
const AMOUNT = { fud: [3, 6], fomo: [2, 4], alpha: [1, 3], kek: [1, 2] };
const mixHash = (seed, a, b, c) => hash(hash(seed, a, b), c, a ^ b);

/** Shards of one cell for a tide. north: the local northern realm (authored surfaces). */
export function findsInCell(seed, tide, cx, cz, north = true) {
  const out = [], roll = mixHash(seed ^ 0x5f1d, cx, cz, tide);
  const zone = zoneAt(seed, cx * FIND_CELL + FIND_CELL / 2, cz * FIND_CELL + FIND_CELL / 2, north);
  const count = 2 + (roll % 3) + (zone.tier - 1);
  for (let i = 0; i < count; i++) {
    const h = mixHash(seed ^ 0x77aa, cx * 31 + i, cz * 17 - i, tide);
    const x = cx * FIND_CELL + (h % FIND_CELL), z = cz * FIND_CELL + ((h >>> 8) % FIND_CELL);
    const col = column(seed, x, z, north);
    if (col.height < SEA_LEVEL || col.top === BLOCK.rampart) continue;
    const here = zoneAt(seed, x, z, north), rare = (h >>> 16) % 5 === 0;
    const mix = FAVOUR[here.style] ?? MIX.open;
    // Ring-lit shards are the rare ones: they lean hard towards KEK.
    const kekWeight = mix[3] * (rare ? 4 : 1), total = mix[0] + mix[1] + mix[2] + kekWeight;
    let pick = (h >>> 18) % total, kind = "kek";
    if (pick < mix[0]) kind = "fud"; else if ((pick -= mix[0]) < mix[1]) kind = "fomo"; else if ((pick -= mix[1]) < mix[2]) kind = "alpha";
    const [lo, span] = AMOUNT[kind];
    // The sunlit Day half has no hunting Lickquidators, so its shards keep safe 1x yields instead of Night Tier 2/3 multipliers.
    const yieldScale = north && z >= EQUATOR_Z ? 1 : here.tier;
    out.push({ id: tide + ":" + cx + ":" + cz + ":" + i, kind, x: x + 0.5, z: z + 0.5, ground: col.height + 1, amount: (lo + ((h >>> 26) % span)) * yieldScale, tier: here.tier, rare, zone: here.id });
  }
  return out;
}
export function findsNear(seed, tide, x, z, radius, north = true) {
  const out = [];
  for (let cx = Math.floor((x - radius) / FIND_CELL); cx <= Math.floor((x + radius) / FIND_CELL); cx++)
    for (let cz = Math.floor((z - radius) / FIND_CELL); cz <= Math.floor((z + radius) / FIND_CELL); cz++)
      for (const f of findsInCell(seed, tide, cx, cz, north)) if (Math.hypot(f.x - x, f.z - z) <= radius) out.push(f);
  return out;
}
/** The find an id names, or null when the id is not of this tide or cell. */
export function findById(seed, id, north = true) {
  const m = /^(\d{1,9}):(-?\d{1,6}):(-?\d{1,6}):(\d{1,2})$/.exec(String(id ?? ""));
  if (!m) return null;
  return findsInCell(seed, Number(m[1]), Number(m[2]), Number(m[3]), north).find((f) => f.id === id) ?? null;
}

// QGOLD rain: where the day's funded coins land. Half fall round the first town so a
// new explorer meets one early; the rest follow the roads and the open regions.
const HUBS = [[12, 1, 150, 16], [0, -700, 140, 6], [12, -330, 260, 8], [696, -1958, 180, 4], [1229, -1689, 200, 3], [1761, -1958, 180, 3]];
export function rainCoins(seed, day, count, north = true) {
  const coins = [], dayKey = Number(String(day).replaceAll("-", "")) || 0;
  let hub = 0, left = HUBS[0][3];
  for (let i = 0; i < count; i++) {
    while (left <= 0 && hub < HUBS.length - 1) left = HUBS[++hub][3];
    left--;
    const [hx, hz, spread] = HUBS[hub];
    for (let attempt = 0; attempt < 12; attempt++) {
      const h = mixHash(seed ^ 0xc01d, dayKey + i * 97, attempt, i), angle = ((h & 0xffff) / 65536) * Math.PI * 2, far = 14 + (((h >>> 16) & 0xff) / 255) * spread;
      const x = Math.floor(hx + Math.cos(angle) * far), z = Math.floor(hz + Math.sin(angle) * far);
      if (z >= EQUATOR_Z - 60) continue;
      const col = column(seed, x, z, north);
      if (col.height < SEA_LEVEL || col.top === BLOCK.rampart) continue;
      coins.push({ id: "rain" + i, x: x + 0.5, z: z + 0.5, ground: col.height + 1 });
      break;
    }
  }
  return coins;
}
