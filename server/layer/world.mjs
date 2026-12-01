import {inFudGlade,forestFloor} from "./daark-trail.mjs";
import {studyFeatures} from "./northern-habitats.mjs";
import {researchGround,researchSurface} from "./northern-roads.mjs";
import {windcutSurface,inWindcut} from "./windcut-reach.mjs";
import {wardSurface} from "./citaadel-parcels.mjs";
import { estateSurface, districtsNear, DISTRICT_PITCH, GREAT_PORTAL } from "./realm-estate.mjs";
import {programSeed, realmColumn, fieldRoad} from "./realm-terrain.mjs";
import {atlasRegions,soundingRoute,regionAt,EQUATOR_Z,frontierBiome} from "./gotchiverse-world.mjs";
export {atlasRegions, regionAt, EQUATOR_Z, SOUTH_DOCK, SOUTH_CAMP, fieldSites} from "./gotchiverse-world.mjs";
export {atlasRoutes} from "./realm-terrain.mjs";
// Layer world generator (docs/LAYER.md). Pure and deterministic: the browser
// renders and the server validates from the same function of
// (layer seed, x, y, z). Only player changes inside plots are stored.
// No Node imports: the client bundles this file directly.

export const CHUNK = 32;
export const HEIGHT = 48;
export const SEA_LEVEL = 11;
/** Distance between district centres, in blocks. District 0 sits at the origin. */
export const DISTRICT = 384;
export const PLOT = 16;
/** Plot pitch: a 16-block plot plus a 4-block road. */
export const PLOT_PITCH = 20;
/** Plot grid index range inside a district (-3..2 on both axes). */
export const PLOT_GRID = 3;
/** Ground level of every settlement (plaza, roads, plots). */
export const SETTLE_Y = 14;
const SETTLE_HALF = PLOT_GRID * PLOT_PITCH + 2;
const SETTLE_BLEND = 26;
/** Builders may dig this many blocks under a plot's ground. */
export const PLOT_DEPTH = 3;
/** Beacons (signal relays): at most one per region of this size. */
export const BEACON_REGION = 64;
export const BEACON_REACH = 3.5;

export const BLOCK = Object.freeze({
  air: 0,
  grass: 1,
  dirt: 2,
  stone: 3,
  sand: 4,
  water: 5,
  wood: 6,
  leaves: 7,
  snow: 8,
  mud: 9,
  crystal: 10,
  plank: 11,
  brick: 12,
  glass: 13,
  lantern: 14,
  moss: 15,
  path: 16,
  forest: 17,
  bloom: 18,
  cactus: 19,
  // ID 20 belongs to expedition diamond ore.
  rampart: 21, ochre: 22, shale: 23, coral: 24, harvest: 25, ember: 26, basalt: 27, marsh: 28, loam: 29,
  // Alchemica crystals that grow wild in the Gotchiverse.
  fud: 30, fomo: 31, alpha: 32, kek: 33,
});
/** Blocks a player may place on their plot. Order is the palette order. */
export const BUILD_BLOCKS = Object.freeze([
  BLOCK.plank,
  BLOCK.brick,
  BLOCK.stone,
  BLOCK.glass,
  BLOCK.lantern,
  BLOCK.grass,
  BLOCK.sand,
  BLOCK.wood,
  BLOCK.leaves,
  BLOCK.crystal,
]);
export const BLOCK_NAMES = Object.freeze(
  Object.fromEntries(Object.entries(BLOCK).map(([name, id]) => [id, name])),
);
export const isSolid = (b) => b !== BLOCK.air && b !== BLOCK.water;

export const BIOMES = Object.freeze([
  "meadow",
  "forest",
  "desert",
  "wetland",
  "crag",
  "crystal",
  "settlement",
]);

// ---------------------------------------------------------------- noise

export function hash(seed, x, z) {
  let h =
    (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const rand = (seed, x, z) => hash(seed, x, z) / 4294967296;
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
function valueNoise(seed, x, z) {
  const xi = Math.floor(x),
    zi = Math.floor(z),
    u = smooth(x - xi),
    v = smooth(z - zi);
  return (
    lerp(
      lerp(rand(seed, xi, zi), rand(seed, xi + 1, zi), u),
      lerp(rand(seed, xi, zi + 1), rand(seed, xi + 1, zi + 1), u),
      v,
    ) *
      2 -
    1
  );
}
function fbm(seed, x, z, octaves) {
  let sum = 0,
    amp = 1,
    freq = 1,
    norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(seed + i * 1013, x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

// ---------------------------------------------------------- settlements

export const districtOf = (x, z) => [
  Math.round(x / DISTRICT),
  Math.round(z / DISTRICT),
];
/** Chebyshev distance from the nearest district centre, in blocks. */
function settlementDistance(x, z) {
  const [dx, dz] = districtOf(x, z);
  return Math.max(Math.abs(x - dx * DISTRICT), Math.abs(z - dz * DISTRICT));
}

/** Plot slots of one district, nearest the plaza first. */
export function districtSlots(dx, dz) {
  const slots = [];
  for (let i = -PLOT_GRID; i < PLOT_GRID; i++)
    for (let j = -PLOT_GRID; j < PLOT_GRID; j++) {
      if ((i === -1 || i === 0) && (j === -1 || j === 0)) continue; // plaza
      slots.push({
        x0: dx * DISTRICT + i * PLOT_PITCH + 2,
        z0: dz * DISTRICT + j * PLOT_PITCH + 2,
        ring: Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)),
        angle: Math.atan2(j + 0.5, i + 0.5),
      });
    }
  return slots
    .sort((a, b) => a.ring - b.ring || a.angle - b.angle)
    .map(({ x0, z0 }) => ({ x0, z0, size: PLOT }));
}
export const SLOTS_PER_DISTRICT = (PLOT_GRID * 2) ** 2 - 4;
/** Districts in a square spiral from the origin: 0 → (0,0), 1 → (1,0), … */
export function districtAt(n) {
  if (n === 0) return [0, 0];
  let ring = 1;
  while ((2 * ring + 1) ** 2 <= n) ring++;
  let k = n - (2 * ring - 1) ** 2;
  const side = 2 * ring;
  if (k < side) return [ring, -ring + 1 + k];
  k -= side;
  if (k < side) return [ring - 1 - k, ring];
  k -= side;
  if (k < side) return [-ring, ring - 1 - k];
  k -= side;
  return [-ring + 1 + k, -ring];
}
/** Global slot number → plot rectangle. Home plots fill outward from the origin. */
export function slotPlot(slot) {
  const district = Math.floor(slot / SLOTS_PER_DISTRICT);
  const [dx, dz] = districtAt(district);
  return districtSlots(dx, dz)[slot % SLOTS_PER_DISTRICT];
}
export const inPlot = (plot, x, z) =>
  x >= plot.x0 && x < plot.x0 + plot.size && z >= plot.z0 && z < plot.z0 + plot.size;

// --------------------------------------------------------------- columns

function naturalColumn(seed, x, z) {
  const continent = fbm(seed, x / 220, z / 220, 4),
    detail = fbm(seed + 7, x / 60, z / 60, 3),
    ridge = 1 - Math.abs(fbm(seed + 13, x / 140, z / 140, 3)),
    temperature = fbm(seed + 21, x / 400, z / 400, 2),
    moisture = fbm(seed + 29, x / 350, z / 350, 2);
  let height =
    13 +
    continent * 11 +
    detail * 4 +
    Math.max(0, ridge - 0.72) * (continent > 0 ? 46 : 16);
  height = Math.max(2, Math.min(HEIGHT - 8, Math.round(height)));
  let biome;
  if (height >= 29) biome = "crag";
  else if (temperature > 0.22 && moisture < -0.02) biome = "desert";
  else if (moisture > 0.28) biome = "wetland";
  else if (temperature < -0.3 && moisture < 0.05) biome = "crystal";
  else if (moisture > 0.04) biome = "forest";
  else biome = "meadow";
  return { height, biome };
}

const estateOpen=new Map();
/** "street" or "lot" inside a district of the land register that is on sale, else null. */
function estateGround(x,z){
  const surface=estateSurface(x,z);
  if(!surface)return null;
  const key=Math.floor((x+DISTRICT_PITCH/2)/DISTRICT_PITCH)+":"+Math.floor((z-GREAT_PORTAL.z+DISTRICT_PITCH/2)/DISTRICT_PITCH);
  let open=estateOpen.get(key);
  if(open===undefined){open=!!districtsNear(x,z,0)[0]?.open;estateOpen.set(key,open);}
  return open?surface:null;
}
/**
 * Surface column at (x, z): ground height, biome and top block. Settlements
 * are flat at SETTLE_Y with roads, a plaza and plots, blended into the land.
 */
export function column(seed, x, z, localNorth=false) {
  // The Day half of the local realm is the Night half mirrored across the equator.
  const nz=localNorth && z>=EQUATOR_Z ? twinBlock(z) : z;
  const land=baseColumn(seed,x,nz,localNorth);
  // Districts on sale: their street cross is paved and no old road runs through a lot.
  // Authored ground (trails, research roads, Lantern Ward, Windcut) keeps its own surface.
  // The land register knows both halves, so it is asked about the column itself.
  const estate=localNorth && estateGround(x,z);
  if(!estate || land.height<SEA_LEVEL || land.top===BLOCK.rampart)return land;
  if(inFudGlade(x,nz) || researchGround(x+.5,nz+.5) || wardSurface(x,nz) || inWindcut(x,nz))return land;
  return {...land,top:estate==="street"?BLOCK.path:land.top===BLOCK.path?BLOCK.grass:land.top};
}
/** The block row on the other half of the local realm that mirrors row z. */
export const twinBlock=(z)=>2*EQUATOR_Z-1-z;
/** A place on the Day half read in the frame of the Night half (regions, zones, charts). */
export const nightFrameZ=(z)=>z>=EQUATOR_Z?2*EQUATOR_Z-z:z;
function baseColumn(seed, x, z, localNorth) {
  if(localNorth && inFudGlade(x,z)){
    const terrain=forestFloor(x+.5,z+.5,column(seed,x,z,false),BLOCK);
    const road=researchGround(x+.5,z+.5);
    return road?researchSurface(terrain,road,BLOCK):terrain;
  }
  const study=localNorth && researchGround(x+.5,z+.5);
  if(study)return researchSurface(column(seed,x,z,false),study,BLOCK);
  const ward=localNorth && wardSurface(x,z);
  if(ward)return {height:SETTLE_Y,biome:"settlement",top:BLOCK[ward]};
  const d = settlementDistance(x, z);
  if (d <= SETTLE_HALF) {
    const [dx, dz] = districtOf(x, z),
      lx = x - dx * DISTRICT,
      lz = z - dz * DISTRICT;
    const plaza = Math.max(Math.abs(lx + 0.5), Math.abs(lz + 0.5)) < 20;
    const inCell = (v) => {
      const m = (((v + PLOT_GRID * PLOT_PITCH) % PLOT_PITCH) + PLOT_PITCH) % PLOT_PITCH;
      return m >= 2 && m < 18;
    };
    const lot = !plaza && inCell(lx) && inCell(lz) && d < PLOT_GRID * PLOT_PITCH;
    return {
      height: SETTLE_Y,
      biome: "settlement",
      top: lot ? BLOCK.grass : BLOCK.path,
    };
  }
  const terrain = realmColumn(seed, x, z, BLOCK, fbm, naturalColumn);
  if (d < SETTLE_HALF + SETTLE_BLEND)
    terrain.height = Math.round(lerp(SETTLE_Y, terrain.height, smooth((d - SETTLE_HALF) / SETTLE_BLEND)));
  return localNorth ? windcutSurface(x,z,terrain,BLOCK) : terrain;
}

/** Natural block (no features) for a known column. */
export function columnBlock(col, y) {
  if (y <= 0) return BLOCK.stone;
  if (y < col.height - 3) return BLOCK.stone;
  // City walls are masonry all the way down to the street.
  if (col.top === BLOCK.rampart && y > SETTLE_Y && y <= col.height) return BLOCK.rampart;
  if (y < col.height)
    return col.top === BLOCK.sand ? BLOCK.sand : col.biome === "crag" ? BLOCK.stone : BLOCK.dirt;
  if (y === col.height) return col.top;
  if (y <= SEA_LEVEL) return BLOCK.water;
  return BLOCK.air;
}

// -------------------------------------------------------------- features

/** Beacons are wilderness landmarks; each region holds at most one. */
export function regionBeacon(seed, rx, rz) {
  const expeditionSeed=seed;
  seed = programSeed(rz*BEACON_REGION + BEACON_REGION/2, seed);
  const h = hash(seed + 404, rx, rz);
  if (h % 100 >= 55) return null;
  const x = rx * BEACON_REGION + 8 + ((h >>> 8) % (BEACON_REGION - 16)),
    z = rz * BEACON_REGION + 8 + ((h >>> 16) % (BEACON_REGION - 16));
  if (settlementDistance(x, z) < SETTLE_HALF + SETTLE_BLEND + 6) return null;
  if(z>=180 && z<=277 && Math.abs(x)<88){
    const [,wreck,guard]=soundingRoute(expeditionSeed);
    if(fieldRoad(expeditionSeed,x,z)<10 || Math.hypot(x+.5-wreck.x,z+.5-wreck.z)<13 || Math.hypot(x+.5-guard.x,z+.5-guard.z)<13)return null;
  }
  const col = column(seed, x, z);
  if (col.height <= SEA_LEVEL || col.height >= HEIGHT - 10) return null;
  return { id: `s${rx}_${rz}`, x, z, y: col.height + 1, biome: col.biome };
}
export function beaconsNear(seed, x, z, radius) {
  const out = [];
  const r0x = Math.floor((x - radius) / BEACON_REGION),
    r1x = Math.floor((x + radius) / BEACON_REGION),
    r0z = Math.floor((z - radius) / BEACON_REGION),
    r1z = Math.floor((z + radius) / BEACON_REGION);
  for (let rx = r0x; rx <= r1x; rx++)
    for (let rz = r0z; rz <= r1z; rz++) {
      const s = regionBeacon(seed, rx, rz);
      if (s && Math.hypot(s.x + 0.5 - x, s.z + 0.5 - z) <= radius) out.push(s);
    }
  return out.sort(
    (a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z),
  );
}
export function beaconById(seed, id) {
  const m = /^s(-?\d{1,7})_(-?\d{1,7})$/.exec(String(id));
  if (!m) return null;
  const s = regionBeacon(seed, Number(m[1]), Number(m[2]));
  return s && s.id === id ? s : null;
}

function treeAt(seed, x, z, col) {
  if(z>=183 && z<=270 && x>0 && x<80){
    const [,wreck,guard]=soundingRoute(seed);
    if(Math.hypot(x+.5-wreck.x,z+.5-wreck.z)<11 || Math.hypot(x+.5-guard.x,z+.5-guard.z)<11 || fieldRoad(seed,x,z)<7)return null;
  }
  // The chimes stand in the sunlit clearing east of the ancient tree.
  if (Math.abs(x + 132) <= 19 && Math.abs(z + 1948) <= 19) return null;
  if (col.biome === "settlement" || col.height <= SEA_LEVEL || col.top === BLOCK.path || col.top === BLOCK.plank || fieldRoad(seed,x,z)<5) return null;
  seed = programSeed(z, seed);
  const density =
    col.biome === "forest"
      ? 0.035
      : col.biome === "meadow"
        ? 0.006
        : col.biome === "desert"
          ? 0.004
          : col.biome === "crystal"
            ? 0.01
            : col.biome === "wetland"
              ? 0.012
              : 0;
  if (rand(seed + 99, x, z) >= density) return null;
  if (settlementDistance(x, z) < SETTLE_HALF + 4) return null;
  return 3 + (hash(seed + 98, x, z) % 3);
}

// Wild growth of the Gotchiverse: Alchemica crystal clusters, bushes and boulders.
// [crystal block (0 = any of the four), crystal chance, bush chance, boulder chance] per cell.
const SCATTER = {
  meadow: [0, 0.0006, 0.004, 0.0015], forest: [BLOCK.fud, 0.0022, 0.003, 0.001], tree: [BLOCK.fud, 0.0022, 0.003, 0.001],
  cave: [BLOCK.fud, 0.003, 0.001, 0.004], glade: [BLOCK.kek, 0.002, 0.002, 0.0006], fields: [0, 0.0004, 0.003, 0.0006],
  steppe: [0, 0.0006, 0.002, 0.002], river: [BLOCK.alpha, 0.0015, 0.004, 0.0015], lake: [BLOCK.alpha, 0.002, 0.002, 0.001],
  peak: [BLOCK.alpha, 0.0016, 0, 0.006], pass: [BLOCK.alpha, 0.0016, 0, 0.006], beyond: [BLOCK.kek, 0.003, 0, 0.004],
  dune: [BLOCK.fomo, 0.0012, 0, 0.002], antenna: [BLOCK.fomo, 0.0012, 0, 0.002], pyramid: [BLOCK.fomo, 0.0012, 0, 0.002],
  springs: [BLOCK.fomo, 0.003, 0, 0.004], volcano: [BLOCK.fomo, 0.003, 0, 0.004], ruins: [BLOCK.fomo, 0.002, 0.001, 0.004],
  arena: [BLOCK.kek, 0.001, 0.002, 0.002], cliff: [BLOCK.alpha, 0.0012, 0.001, 0.004], beach: [BLOCK.alpha, 0.0008, 0.001, 0.001],
  reef: [BLOCK.alpha, 0.002, 0, 0],
  // Southern frontier belts.
  wetland: [BLOCK.alpha, 0.002, 0.004, 0.001], crag: [BLOCK.fomo, 0.003, 0, 0.005], desert: [BLOCK.fomo, 0.0015, 0, 0.002],
  southwood: [BLOCK.fud, 0.0025, 0.004, 0.001],
};
const SOUTH_BELTS = ["wetland", "crag", "desert", "southwood"];
/** Region style of a column: atlas biome in the north, frontier belt in the south. */
export function styleAt(seed, x, z) {
  if (z >= EQUATOR_Z) return SOUTH_BELTS[(frontierBiome(seed).id + Math.max(0, Math.floor((z - EQUATOR_Z) / 512))) % 4];
  return regionAt(x, z)?.biome ?? "meadow";
}
function scatterAt(seed, x, z, col, localNorth) {
  if (!localNorth && z < EQUATOR_Z + 20) return null;
  if (col.biome === "settlement" || col.height <= SEA_LEVEL || col.height > HEIGHT - 8) return null;
  if (col.top === BLOCK.path || col.top === BLOCK.plank || col.top === BLOCK.rampart) return null;
  const s = programSeed(z, seed), r = rand(s + 311, x, z);
  if (r >= 0.012) return null;
  const table = SCATTER[styleAt(seed, x, z)];
  // Keep roads, camps and the encounter aprons clear for walking and the chase camera.
  if (!table || fieldRoad(seed, x, z) < 10 || settlementDistance(x, z) < SETTLE_HALF + 4) return null;
  if (z >= 172 && z <= 287 && x > -6 && x < 104) {
    const [, wreck, guard] = soundingRoute(seed);
    if (Math.hypot(x + 0.5 - wreck.x, z + 0.5 - wreck.z) < 14 || Math.hypot(x + 0.5 - guard.x, z + 0.5 - guard.z) < 14) return null;
  }
  if (Math.abs(x + 132) <= 21 && Math.abs(z + 1948) <= 21) return null;
  const [crystal, pc, pb, pr] = table;
  if (r < pc) return { kind: "crystal", block: crystal || BLOCK.fud + (hash(s + 312, x, z) % 4), size: 1 + (hash(s + 313, x, z) % 3) };
  if (r < pc + pb) return { kind: "bush", block: BLOCK.leaves, size: hash(s + 314, x, z) % 2 };
  if (r < pc + pb + pr)
    return { kind: "boulder", block: col.top === BLOCK.basalt || col.top === BLOCK.ember ? BLOCK.basalt : col.biome === "crag" ? BLOCK.shale : BLOCK.stone, size: hash(s + 315, x, z) % 3 };
  return null;
}
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
function growScatter(seed, x, z, col, wild, inside, put) {
  const s = programSeed(z, seed);
  const stack = (px, pz, tall) => {
    if (tall <= 0 || !inside(px, pz)) return;
    const c = px === x && pz === z ? col : column(seed, px, pz);
    if (c.height <= SEA_LEVEL || c.top === BLOCK.path || c.top === BLOCK.plank || Math.abs(c.height - col.height) > 1) return;
    for (let y = 0; y < tall; y++) put(px, c.height + 1 + y, pz, wild.block);
  };
  if (wild.kind === "crystal") {
    stack(x, z, wild.size + 1);
    for (let i = 0; i < 4; i++) if (hash(s + 320 + i, x, z) % 3 === 0) stack(x + AROUND[i][0], z + AROUND[i][1], 1 + (hash(s + 330 + i, x, z) % Math.max(1, wild.size)));
  } else if (wild.kind === "bush") {
    stack(x, z, 1 + wild.size);
    for (let i = 0; i < 4; i++) if (hash(s + 340 + i, x, z) % 4 !== 0) stack(x + AROUND[i][0], z + AROUND[i][1], 1);
  } else {
    stack(x, z, wild.size === 2 ? 2 : 1);
    if (wild.size > 0) for (let i = 0; i < (wild.size === 2 ? 8 : 4); i++) if (hash(s + 350 + i, x, z) % 5 !== 0) stack(x + AROUND[i][0], z + AROUND[i][1], i < 4 && wild.size === 2 && hash(s + 360 + i, x, z) % 2 ? 2 : 1);
  }
}

/**
 * Feature blocks (trees, cacti, crystal spires, beacons, the plaza spire)
 * whose voxels fall inside [x0, x1) × [z0, z1). Calls put(x, y, z, block).
 */
export function forEachFeature(seed, x0, z0, x1, z1, put, localNorth=false) {
  if(localNorth && z1>EQUATOR_Z){
    // South of the equator the local realm mirrors the north, feature for feature.
    if(z0<EQUATOR_Z)featuresIn(seed,x0,z0,x1,EQUATOR_Z,put,true);
    const from=Math.max(z0,EQUATOR_Z);
    featuresIn(seed,x0,twinBlock(z1-1),x1,twinBlock(from)+1,(x,y,z,block)=>put(x,y,twinBlock(z),block),true);
    return;
  }
  featuresIn(seed,x0,z0,x1,z1,put,localNorth);
}
function featuresIn(seed, x0, z0, x1, z1, put, localNorth) {
  const pad = 3;
  for (let x = x0 - pad; x < x1 + pad; x++)
    for (let z = z0 - pad; z < z1 + pad; z++) {
      if(localNorth && (inWindcut(x,z) || inFudGlade(x,z) || researchGround(x+.5,z+.5)))continue;
      const col = column(seed, x, z);
      const tall = treeAt(seed, x, z, col);
      const inside = (px, pz) => px >= x0 && px < x1 && pz >= z0 && pz < z1;
      if (!tall) {
        const wild = scatterAt(seed, x, z, col, localNorth);
        if (wild) growScatter(seed, x, z, col, wild, inside, put);
        continue;
      }
      const base = col.height + 1;
      if (col.biome === "desert") {
        if (inside(x, z))
          for (let y = 0; y < tall; y++) put(x, base + y, z, BLOCK.cactus);
        continue;
      }
      if (col.biome === "crystal") {
        if (inside(x, z))
          for (let y = 0; y < tall + 1; y++) put(x, base + y, z, BLOCK.crystal);
        continue;
      }
      for (let ox = -2; ox <= 2; ox++)
        for (let oz = -2; oz <= 2; oz++)
          for (let oy = tall - 2; oy <= tall + 1; oy++) {
            const r = Math.abs(ox) + Math.abs(oz) + Math.max(0, oy - tall) * 2;
            if (r > (oy >= tall ? 2 : 3)) continue;
            if ((Math.abs(ox) === 2 || Math.abs(oz) === 2) && hash(programSeed(z,seed), x + ox * 7 + oy, z + oz * 7) % 3 === 0)
              continue;
            if (inside(x + ox, z + oz)) put(x + ox, base + oy, z + oz, BLOCK.leaves);
          }
      if (inside(x, z))
        for (let y = 0; y < tall; y++) put(x, base + y, z, BLOCK.wood);
    }
  // Beacons: a 5×5 platform, four pillars and a crystal core with a lamp.
  for (const s of beaconsNear(seed, (x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) + BEACON_REGION)) {
    for (let ox = -2; ox <= 2; ox++)
      for (let oz = -2; oz <= 2; oz++) {
        const px = s.x + ox,
          pz = s.z + oz;
        if (px < x0 || px >= x1 || pz < z0 || pz >= z1) continue;
        const ground = column(seed, px, pz).height;
        for (let y = Math.min(ground + 1, s.y); y < s.y; y++) put(px, y, pz, BLOCK.stone);
        put(px, s.y, pz, Math.abs(ox) + Math.abs(oz) <= 1 ? BLOCK.brick : BLOCK.moss);
        for (let y = s.y + 1; y < s.y + 7; y++) put(px, y, pz, BLOCK.air);
        if (Math.abs(ox) === 2 && Math.abs(oz) === 2)
          for (let y = s.y + 1; y <= s.y + 3; y++) put(px, y, pz, BLOCK.brick);
        if (ox === 0 && oz === 0) {
          put(px, s.y + 1, pz, BLOCK.crystal);
          put(px, s.y + 2, pz, BLOCK.lantern);
        }
      }
  }
  forEachAtlasFeature(x0,z0,x1,z1,put,localNorth);
  if(localNorth)studyFeatures(x0,z0,x1,z1,put,researchGround,(x,z)=>column(seed,x,z,true),BLOCK);
  // District plaza beacon.
  const [dx, dz] = districtOf((x0 + x1) / 2, (z0 + z1) / 2);
  const cx = dx * DISTRICT,
    cz = dz * DISTRICT;
  for (let ox = -2; ox <= 1; ox++)
    for (let oz = -2; oz <= 1; oz++) {
      const px = cx + ox,
        pz = cz + oz;
      if (px < x0 || px >= x1 || pz < z0 || pz >= z1) continue;
      const edge = ox === -2 || ox === 1 || oz === -2 || oz === 1;
      put(px, SETTLE_Y + 1, pz, edge ? BLOCK.brick : BLOCK.stone);
      if (!edge) {
        for (let y = SETTLE_Y + 2; y < SETTLE_Y + 7; y++) put(px, y, pz, BLOCK.crystal);
        put(px, SETTLE_Y + 7, pz, BLOCK.lantern);
      } else if ((ox === -2 || ox === 1) && (oz === -2 || oz === 1)) {
        put(px, SETTLE_Y + 2, pz, BLOCK.lantern);
      }
    }
}

/** Human-readable biome under a point (HUD). */
export const biomeAt = (seed, x, z) => column(seed, Math.floor(x), Math.floor(z)).biome;

/** Blocky explorer outfits: colours only, no wearable ownership implied. */
export const OUTFITS = Object.freeze([
  Object.freeze({ id: "nebula", suit: "#6b4fd8", trim: "#f2c94c", visor: "#7ff3ff" }),
  Object.freeze({ id: "solar", suit: "#f08a24", trim: "#fff1c1", visor: "#2a1a5e" }),
  Object.freeze({ id: "comet", suit: "#e8edf7", trim: "#4fb6ff", visor: "#1d2340" }),
  Object.freeze({ id: "moss", suit: "#3f8f5a", trim: "#c9f27a", visor: "#ffd36e" }),
  Object.freeze({ id: "void", suit: "#1f1b2e", trim: "#ff5fd2", visor: "#9b8cff" }),
  Object.freeze({ id: "ember", suit: "#b8323a", trim: "#ffb36b", visor: "#fff4d6" }),
]);
export const outfitById = (id) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];

// Silhouettes that can be approached, climbed or walked through in the real voxel engine.
// The landmarks are indexed by nearby chunks so a mobile chunk never scans the atlas.
const landmarks=[
 ["tree-of-fud","tree",18],["great-portal","portal",19],["genesis-blocks","pyramid",16],
 ["the-aarena","arena",20],["liquidator-ruins","ruins",17],["broken-line","antenna",18],
 ["alpha-river-valley","bridge",36],["caaverns","cave",13],["the-infinity-cliffs","cliff",18],
 ["rofl-reefs","reef",15]
];
const landmarkChunks=new Map();
for(const [id,kind,radius] of landmarks){
 const site=atlasRegions.find(r=>r.id===id);
 for(let x=Math.floor((site.x-radius)/CHUNK);x<=Math.floor((site.x+radius)/CHUNK);x++)
  for(let z=Math.floor((site.z-radius)/CHUNK);z<=Math.floor((site.z+radius)/CHUNK);z++){
   const key=x+','+z,entries=landmarkChunks.get(key)??[];entries.push({site,kind,radius});landmarkChunks.set(key,entries);
  }
}
function forEachAtlasFeature(x0,z0,x1,z1,put,localNorth){
 const nearby=new Set();
 for(let cx=Math.floor(x0/CHUNK);cx<=Math.floor((x1-1)/CHUNK);cx++)
  for(let cz=Math.floor(z0/CHUNK);cz<=Math.floor((z1-1)/CHUNK);cz++)
   for(const place of landmarkChunks.get(cx+','+cz)??[])nearby.add(place.site.id);
 for(const [id,kind,r] of landmarks){
  if(!nearby.has(id) || (localNorth && kind==="tree"))continue;
  const s=atlasRegions.find(p=>p.id===id);
  for(let x=Math.max(x0,s.x-r);x<Math.min(x1,s.x+r+1);x++)
   for(let z=Math.max(z0,s.z-r);z<Math.min(z1,s.z+r+1);z++){
    const dx=x-s.x,dz=z-s.z,ax=Math.abs(dx),az=Math.abs(dz),d=Math.hypot(dx,dz);
    const h=column(0x51a7e,x,z).height;
    const fill=(a,b,block)=>{for(let y=Math.max(1,a);y<=Math.min(b,HEIGHT-1);y++)put(x,y,z,block);};
    if(kind==='tree'){
      if(d<3.8)fill(h+1,32,BLOCK.wood);
      if(d<16 && d>2 && Math.min(Math.abs(dx-dz),Math.abs(dx+dz),ax,az)<1.7)
       fill(h+1,h+1+Math.floor((16-d)/4),BLOCK.wood);
      if(d<17){const crown=Math.floor(39-d*.34+Math.sin(dx*.46)*1.2+Math.cos(dz*.4));
       fill(crown-3,crown,d<9?BLOCK.leaves:BLOCK.bloom);}
    }else if(kind==='portal'){
      // Polished frame with a clear pedestrian opening.
      if(az<=3&&(ax>=12&&ax<=15))fill(h+1,35,BLOCK.rampart);
      if(ax<=14&&az<=3)fill(35+Math.floor((14-ax)/3),38+Math.floor((14-ax)/3),BLOCK.crystal);
    }else if(kind==='pyramid'){
      const n=Math.max(ax,az);if(n<16)fill(h+1,h+2*Math.ceil((16-n)/3),BLOCK.ochre);
    }else if(kind==='arena'){
      if(d>12&&d<20&&ax>2)fill(h+1,h+1+Math.floor((d-12)/2),Math.floor(d)%3===0?BLOCK.rampart:BLOCK.stone);
    }else if(kind==='ruins'){
      if(d>9&&d<12&&dx*dz>0)fill(h+1,h+6+Math.floor(Math.sin(dx)*2),BLOCK.shale);
    }else if(kind==='antenna'){
      if(az<2&&[0,8,16].includes(ax))fill(h+1,h+12-ax/4,BLOCK.stone);
      if(ax<6&&az<2)fill(h+9,h+9,BLOCK.crystal);
    }else if(kind==='bridge'){
      if(az<4){fill(15,15,BLOCK.plank);if(ax%12<=1&&az>=2)fill(h+1,15,BLOCK.stone);}
    }else if(kind==='cave'){
      if(ax<11&&az<12&&(ax>7||az>8||dz<0)){
       const roof=24+Math.floor((10-ax)/3);if(ax>7||dz< -9)fill(h+1,roof,BLOCK.stone);
       else fill(roof-2,roof,BLOCK.stone);}
    }else if(kind==='cliff'){
      if(ax%5<3&&az<8&&d<18)fill(h+1,h+2+Math.floor((18-d)/3),BLOCK.basalt);
    }else if(kind==='reef'){
      if(d<12&&Math.abs(Math.sin(dx*.7)+Math.cos(dz*.8))>.95)
       fill(h+1,h+2+Math.floor((12-d)/3),BLOCK.coral);
    }
   }
 }
}
