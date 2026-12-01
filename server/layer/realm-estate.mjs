// REALM estate of the Gotchiverse layer (pure and deterministic, shared by browser
// and server). It keeps what the original Aavegotchi Gotchiverse published about
// its land and adapts the placement to this map:
//
//   - 420,069 parcels in all, 155,069 of them in Act 1 (the Citaadel and the Grid),
//     the rest in the Beyond (wiki.aavegotchi.com/gotchiverse)
//   - four sizes at one block per original map pixel: Humble 8x8, Reasonable 16x16,
//     Spacious 32x64 and Paartner 64x64
//   - two parcels in five are Humble, two are Reasonable and one is Spacious
//     (the chart "REALM size distribution" of the same page)
//   - the Citaadel is a grid of nine by six districts numbered 1 to 49, District 1
//     in six parts at its middle (the map "Gotchiverse map with districts")
//
// Half of the supply stands on the Night half (north of the equator) and half on
// the Day half, which mirrors the Night layout across the equator. The Citaadel
// is the land inside the walls of the painted city, and the district map is laid
// over those walls folded along its middle row: its upper three rows lie on the
// Night half and its lower three on the Day half. District 1 therefore straddles
// the Ring, and both starting courts stand in it (the owner's rule: an explorer
// always starts in District 1). Every district keeps its number and neighbours.
// The atlas is painted at a quarter of the old scale while a parcel keeps its old
// size, so a district here holds fewer parcels than its namesake did. The Grid is
// all land outside the walls, as the wiki defines it, and the Beyond lies further
// still. Every parcel has a serial number: the Citaadel is numbered first, outward
// from the Great Portal, then the Grid, then the Beyond, so the numbers of the
// original acts hold exactly. Nothing here is stored: only bought parcels are
// saved, by the action module (gotchiverse-estate.mjs).
//
// Not published by the wiki and therefore OUR assumption: how many parcels the
// Citaadel holds (here it follows from the painted walls), the count of Paartner
// parcels, and the street plan of a block.
import { atlasRegions, regionAt, EQUATOR_Z } from "./gotchiverse-world.mjs";
import { researchSites } from "./northern-fieldwork.mjs";
import { atlasRoutes } from "./realm-terrain.mjs";

export const REALM_TOTAL = 420_069;
export const REALM_ACT_ONE = 155_069;
export const HALVES = Object.freeze(["night", "day"]);
export const HALF_TOTAL = Object.freeze({ night: Math.ceil(REALM_TOTAL / 2), day: Math.floor(REALM_TOTAL / 2) });
const actOne = { night: Math.ceil(REALM_ACT_ONE / 2), day: Math.floor(REALM_ACT_ONE / 2) };
const zoneLast = (id, side) => (id === "citaadel" ? survey().citaadel : id === "grid" ? actOne[side] : HALF_TOTAL[side]);
const zone = (id, name, ring) => Object.freeze({ id, name, ring, get last() { return { night: zoneLast(id, "night"), day: zoneLast(id, "day") }; } });
/**
 * The three zones. `last` is the last serial of the zone on each half: the
 * Citaadel ends where its districts end, the Grid where Act 1 ends.
 */
export const ZONES = Object.freeze([zone("citaadel", "The Citaadel", 0), zone("grid", "The Grid", 1), zone("beyond", "The Beyond", 2)]);
export const PARCEL_SIZES = Object.freeze({
  humble: Object.freeze({ name: "Humble", width: 8, depth: 8 }),
  reasonable: Object.freeze({ name: "Reasonable", width: 16, depth: 16 }),
  spacious: Object.freeze({ name: "Spacious", width: 32, depth: 64 }),
  paartner: Object.freeze({ name: "Paartner", width: 64, depth: 64 }),
});

/** A block of the street plan (a "district" in this module's functions) is four 64-block quarters around a 16-block street cross. */
export const QUARTER = 64;
export const STREET = 16;
export const DISTRICT_SIZE = QUARTER * 2 + STREET;
/** Blocks repeat on this pitch; the 32 blocks between two of them stay open land. */
export const DISTRICT_PITCH = DISTRICT_SIZE + 32;
/** Share of each size in the whole REALM, as the original chart gives it. Paartner parcels are a rare extra. */
export const SIZE_SHARE = Object.freeze({ humble: 0.4, reasonable: 0.4, spacious: 0.2 });
/**
 * What one quarter holds, and how often (weights out of 252). The weights give
 * the shares above: per 252 quarters 768 Humble, 768 Reasonable, 380 Spacious
 * and 2 Paartner parcels.
 */
export const QUARTER_PLANS = Object.freeze([
  Object.freeze({ id: "spacious", weight: 166, count: 2, lots: Object.freeze({ spacious: 2 }) }),
  Object.freeze({ id: "mixed", weight: 48, count: 21, lots: Object.freeze({ spacious: 1, reasonable: 4, humble: 16 }) }),
  Object.freeze({ id: "reasonable", weight: 36, count: 16, lots: Object.freeze({ reasonable: 16 }) }),
  Object.freeze({ id: "paartner", weight: 2, count: 1, lots: Object.freeze({ paartner: 1 }) }),
]);
const PLAN_WEIGHT = QUARTER_PLANS.reduce((sum, plan) => sum + plan.weight, 0);
/** The original district map, row by row from the north. District 1 has six parts. */
export const CITAADEL_ROWS = Object.freeze([
  Object.freeze(["43", "20", "21", "22", "23", "24", "25", "26", "44"]),
  Object.freeze(["42", "19", "4", "5", "6", "7", "8", "27", "45"]),
  Object.freeze(["41", "18", "3", "1a", "1b", "1c", "9", "28", "46"]),
  Object.freeze(["40", "17", "2", "1f", "1e", "1d", "10", "29", "47"]),
  Object.freeze(["39", "16", "15", "14", "13", "12", "11", "30", "48"]),
  Object.freeze(["38", "37", "36", "35", "34", "33", "32", "31", "49"]),
]);
const portalRegion = atlasRegions.find((r) => r.id === "great-portal");
const cityRegion = atlasRegions.find((r) => r.id === "the-citaadel");
/** The walls of the Citaadel on the Night half: the painted city of the atlas. */
export const CITAADEL_WALLS = Object.freeze({
  x0: Math.round(cityRegion.x - cityRegion.width / 2), z0: Math.round(cityRegion.z - cityRegion.depth / 2),
  x1: Math.round(cityRegion.x + cityRegion.width / 2), z1: Math.round(cityRegion.z + cityRegion.depth / 2),
});
/** The Great Portal of the Night half and its mirror point on the Day half. */
export const GREAT_PORTAL = Object.freeze({ x: portalRegion.x, z: portalRegion.z });
export const DAY_PORTAL = Object.freeze({ x: portalRegion.x, z: 2 * EQUATOR_Z - portalRegion.z });

const ESTATE_SEED = 0x6e57a7e;
const HALF_SPAN = DISTRICT_SIZE / 2;
const half = (z) => (z < EQUATOR_Z ? "night" : "day");
export const halfAt = half;
/** Block row on the other half that mirrors a block row of this one. */
export const mirrorBlock = (z) => 2 * EQUATOR_Z - 1 - z;
/** Point on the other half that mirrors a point of this one. */
export const mirrorZ = (z) => 2 * EQUATOR_Z - z;

function mix(seed, x, z) {
  let h = (seed ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// Land that keeps its authored scenery: the start of the game, the sanctuary of
// the Great Portal, open water and the research stations of the northern roads.
const KEEP = [
  { x0: -100, z0: -64, x1: 96, z1: EQUATOR_Z },
  { x0: portalRegion.x - portalRegion.width / 2 - 16, z0: portalRegion.z - portalRegion.depth / 2 - 16, x1: portalRegion.x + portalRegion.width / 2 + 16, z1: portalRegion.z + portalRegion.depth / 2 + 16 },
];
const WET = new Set(["reef", "sea", "lake", "river", "springs", "tree", "arena", "portal", "beach", "cliff"]);
/** Last block row a Night district may reach, so the shore of the equator stays free. */
const SHORE = EQUATOR_Z - 64;
const siteCells = new Set();
const cellX = (x) => Math.floor((x + DISTRICT_PITCH / 2) / DISTRICT_PITCH);
const cellZ = (z) => Math.floor((z - GREAT_PORTAL.z + DISTRICT_PITCH / 2) / DISTRICT_PITCH);
for (const s of researchSites)
  for (const dx of [-24, 24]) for (const dz of [-24, 24]) siteCells.add(cellX(s.x + dx) + ":" + cellZ(s.z + dz));

// Districts step aside for the roads of the atlas. The routes are read on first
// use, so this module and the terrain may import each other.
let roadCells = null;
function onRoad(i, j) {
  if (!roadCells) {
    roadCells = new Set();
    for (const route of atlasRoutes)
      for (let k = 1; k < route.length; k++) {
        const a = route[k - 1], b = route[k], length = Math.max(1, Math.hypot(b.x - a.x, b.z - a.z));
        for (let t = 0; t <= length; t += 6) {
          const x = a.x + ((b.x - a.x) * t) / length, z = a.z + ((b.z - a.z) * t) / length;
          for (const dx of [-8, 8]) for (const dz of [-8, 8]) {
            const ci = cellX(x + dx), cj = cellZ(z + dz);
            if (Math.abs(x + dx - ci * DISTRICT_PITCH) <= HALF_SPAN && Math.abs(z + dz - GREAT_PORTAL.z - cj * DISTRICT_PITCH) <= HALF_SPAN) roadCells.add(ci + ":" + cj);
          }
        }
      }
  }
  return roadCells.has(i + ":" + j);
}
function usable(i, j) {
  const cx = i * DISTRICT_PITCH, cz = GREAT_PORTAL.z + j * DISTRICT_PITCH;
  const x0 = cx - HALF_SPAN, z0 = cz - HALF_SPAN, x1 = cx + HALF_SPAN, z1 = cz + HALF_SPAN;
  if (z1 > SHORE) return false;
  for (const k of KEEP) if (x0 < k.x1 && x1 > k.x0 && z0 < k.z1 && z1 > k.z0) return false;
  if (siteCells.has(i + ":" + j) || onRoad(i, j)) return false;
  for (const [px, pz] of [[cx, cz], [x0, z0], [x1 - 1, z0], [x0, z1 - 1], [x1 - 1, z1 - 1]]) {
    const r = regionAt(px, pz);
    if (r && WET.has(r.biome)) return false;
  }
  return true;
}
/** Row of street blocks that touches the shore of the equator. */
const SHORE_ROW = Math.floor((SHORE - HALF_SPAN - GREAT_PORTAL.z) / DISTRICT_PITCH);
// The block east of the court is laid out by hand: Guild Row needs a row of
// Reasonable houses, and a newcomer should see Humble land from the start.
const COURT_BLOCK = Object.freeze({ i: 1, j: SHORE_ROW, plans: ["reasonable", "mixed", "mixed", "spacious"] });
function quarters(i, j) {
  const out = [], court = i === COURT_BLOCK.i && j === COURT_BLOCK.j;
  for (let q = 0; q < 4; q++) {
    let roll = mix(ESTATE_SEED, i * 4 + q, j) % PLAN_WEIGHT, plan = QUARTER_PLANS[0];
    for (const m of QUARTER_PLANS) { if (roll < m.weight) { plan = m; break; } roll -= m.weight; }
    if (court) plan = QUARTER_PLANS.find((m) => m.id === COURT_BLOCK.plans[q]);
    // A quarter with a Spacious parcel lies either way, as the old REALM laid them.
    out.push({ plan, count: plan.count, turned: (plan.id === "spacious" || plan.id === "mixed") && (mix(ESTATE_SEED + 7, i * 4 + q, j) & 1) === 1 });
  }
  return out;
}
/** Size of the parcel with this index inside a quarter. A mixed quarter numbers its Spacious parcel first, then four Reasonable, then sixteen Humble. */
const sizeIn = (plan, index) => (plan.id !== "mixed" ? plan.id : index === 0 ? "spacious" : index < 5 ? "reasonable" : "humble");
/** Rectangle of a parcel inside its quarter, before the quarter is turned. */
function lotIn(plan, index) {
  if (plan.id === "paartner") return { x: 0, z: 0, width: 64, depth: 64 };
  if (plan.id === "spacious") return { x: index * 32, z: 0, width: 32, depth: 64 };
  if (plan.id === "reasonable") return { x: (index % 4) * 16, z: Math.floor(index / 4) * 16, width: 16, depth: 16 };
  if (index === 0) return { x: 0, z: 0, width: 32, depth: 64 };
  if (index < 5) return { x: 32 + ((index - 1) % 2) * 16, z: Math.floor((index - 1) / 2) * 16, width: 16, depth: 16 };
  return { x: 32 + ((index - 5) % 4) * 8, z: 32 + Math.floor((index - 5) / 4) * 8, width: 8, depth: 8 };
}
/** Index of the parcel under a spot of a quarter, before the quarter is turned. */
function indexIn(plan, u, v) {
  if (plan.id === "paartner") return 0;
  if (plan.id === "spacious") return Math.floor(u / 32);
  if (plan.id === "reasonable") return Math.floor(v / 16) * 4 + Math.floor(u / 16);
  if (u < 32) return 0;
  return v < 32 ? 1 + Math.floor(v / 16) * 2 + Math.floor((u - 32) / 16) : 5 + Math.floor((v - 32) / 8) * 4 + Math.floor((u - 32) / 8);
}

// The district map over the walls, folded along its middle: nine columns and
// three rows on each half. The Night half holds the upper three rows of the map,
// the Day half the lower three, so the two parts of District 1 that touch the
// Ring (1b above, 1e below) are where every explorer starts.
const COLUMNS = CITAADEL_ROWS[0].length, ROWS = CITAADEL_ROWS.length / 2;
const edges = (from, to, parts) => Array.from({ length: parts + 1 }, (_, n) => Math.round(from + ((to - from) * n) / parts));
const EDGE_X = edges(CITAADEL_WALLS.x0, CITAADEL_WALLS.x1, COLUMNS), EDGE_Z = edges(CITAADEL_WALLS.z0, CITAADEL_WALLS.z1, ROWS);
const slot = (edge, v) => { let n = edge.length - 2; while (n > 0 && v < edge[n]) n--; return n; };
/** Whether a whole street block stands inside the walls. */
const withinWalls = (i, j) => {
  const cx = i * DISTRICT_PITCH, cz = GREAT_PORTAL.z + j * DISTRICT_PITCH;
  return cx - HALF_SPAN >= CITAADEL_WALLS.x0 && cx + HALF_SPAN <= CITAADEL_WALLS.x1 && cz - HALF_SPAN >= CITAADEL_WALLS.z0 && cz + HALF_SPAN <= CITAADEL_WALLS.z1;
};
/** Column and band (0 far from the Ring, 2 beside it) of a spot in Night coordinates, or null outside the walls. */
const citaadelCell = (x, z) => (x >= CITAADEL_WALLS.x0 && x < CITAADEL_WALLS.x1 && z >= CITAADEL_WALLS.z0 && z < CITAADEL_WALLS.z1 ? { column: slot(EDGE_X, x), band: slot(EDGE_Z, z) } : null);
/** Row of the original map a band of a half shows: the Day half mirrors the Night half, so its rows run the other way. */
const mapRow = (side, band) => (side === "night" ? band : 2 * ROWS - 1 - band);
const districtName = (side, cell) => CITAADEL_ROWS[mapRow(side, cell.band)][cell.column];
function districtView(side, cell) {
  const id = districtName(side, cell), x0 = EDGE_X[cell.column], z0 = EDGE_Z[cell.band], width = EDGE_X[cell.column + 1] - x0, depth = EDGE_Z[cell.band + 1] - z0;
  return { id, name: "District " + id, half: side, column: cell.column, row: mapRow(side, cell.band), x0, z0: side === "night" ? z0 : 2 * EQUATOR_Z - z0 - depth, width, depth };
}
/** The Citaadel district over a spot, as the original map numbers it, or null outside the walls. */
export function citaadelDistrictAt(x, z) {
  const side = half(z), cell = citaadelCell(x, side === "night" ? z : mirrorZ(z));
  return cell ? districtView(side, cell) : null;
}
/** The 27 districts of the Citaadel on a half (three parts of District 1 among them), row by row as the original map reads. */
export function citaadelDistricts(side) {
  const out = [];
  for (let n = 0; n < ROWS; n++) for (let column = 0; column < COLUMNS; column++) out.push(districtView(side, { column, band: side === "night" ? n : ROWS - 1 - n }));
  return out;
}
/** Number of the district a Night rectangle belongs to on a half: the one under its middle. */
const districtOf = (side, r) => districtName(side, citaadelCell(r.x + r.width / 2, r.z + r.depth / 2));

/**
 * How many parcels of each half are on sale: the Citaadel. The Grid and the
 * Beyond unlock in later waves, as the original acts did.
 */
export const estateOpen = () => survey().citaadel;

let plan = null;
/** Night blocks in the order of their serials: the Citaadel outward from the Great Portal, then all other land by distance. */
function survey() {
  if (plan) return plan;
  const cells = [];
  for (let reach = 72; ; reach += 24) {
    cells.length = 0;
    let room = 0;
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) {
        if (!usable(i, j)) continue;
        const quads = quarters(i, j), count = quads.reduce((sum, q) => sum + q.count, 0), far = Math.hypot(i, j), inner = withinWalls(i, j);
        cells.push({ i, j, quads, count, far, inner });
        if (far <= reach) room += count;
      }
    // Only a full disc is ordered correctly: stop once the disc alone holds the half.
    if (room >= HALF_TOTAL.night) { const limit = reach; cells.splice(0, cells.length, ...cells.filter((c) => c.far <= limit)); break; }
  }
  cells.sort((a, b) => b.inner - a.inner || a.far - b.far || a.j - b.j || a.i - b.i);
  const list = [], byCell = new Map();
  let next = 1, citaadel = 0;
  for (const c of cells) {
    if (next > HALF_TOTAL.night) break;
    const d = { rank: list.length + 1, i: c.i, j: c.j, inner: c.inner, x0: c.i * DISTRICT_PITCH - HALF_SPAN, z0: GREAT_PORTAL.z + c.j * DISTRICT_PITCH - HALF_SPAN, quads: c.quads, first: next, count: c.count };
    next += c.count;
    if (c.inner) citaadel = next - 1;
    list.push(d);
    byCell.set(c.i + ":" + c.j, d);
  }
  plan = { list, byCell, citaadel };
  return plan;
}

const zoneOf = (side, serial) => ZONES.find((z) => serial <= zoneLast(z.id, side)) ?? ZONES[2];
const districtId = (side, rank) => (side === "night" ? "N" : "D") + String(rank).padStart(4, "0");
const QUAD_AT = [[0, 0], [QUARTER + STREET, 0], [0, QUARTER + STREET], [QUARTER + STREET, QUARTER + STREET]];

function publicDistrict(side, d) {
  const issued = Math.max(0, Math.min(d.count, HALF_TOTAL[side] - d.first + 1));
  if (!issued) return null;
  const z0 = side === "night" ? d.z0 : 2 * EQUATOR_Z - d.z0 - DISTRICT_SIZE;
  return {
    id: districtId(side, d.rank), half: side, rank: d.rank, x0: d.x0, z0, size: DISTRICT_SIZE,
    zone: zoneOf(side, d.first).id, ring: zoneOf(side, d.first).ring, citaadel: d.inner ? districtOf(side, { x: d.x0, z: d.z0, width: DISTRICT_SIZE, depth: DISTRICT_SIZE }) : null,
    first: d.first, count: issued, open: d.first <= survey().citaadel,
    quarters: d.quads.map((q, n) => ({ type: q.plan.id, x0: d.x0 + QUAD_AT[n][0], z0: side === "night" ? d.z0 + QUAD_AT[n][1] : z0 + DISTRICT_SIZE - QUAD_AT[n][1] - QUARTER })),
  };
}
/** Rectangle of the parcel with this index inside a quarter, in Night coordinates. */
function lot(d, q, index) {
  const quad = d.quads[q], r = lotIn(quad.plan, index), ox = d.x0 + QUAD_AT[q][0], oz = d.z0 + QUAD_AT[q][1];
  return quad.turned ? { x: ox + r.z, z: oz + r.x, width: r.depth, depth: r.width } : { x: ox + r.x, z: oz + r.z, width: r.width, depth: r.depth };
}
function parcel(side, d, q, index) {
  let serial = d.first + index;
  for (let n = 0; n < q; n++) serial += d.quads[n].count;
  if (serial > HALF_TOTAL[side]) return null;
  const r = lot(d, q, index), zone = zoneOf(side, serial), inner = serial <= survey().citaadel;
  return {
    id: (side === "night" ? "n" : "d") + serial, serial, half: side, zone: zone.id, ring: zone.ring, size: sizeIn(d.quads[q].plan, index),
    x: r.x, z: side === "night" ? r.z : 2 * EQUATOR_Z - r.z - r.depth, width: r.width, depth: r.depth,
    district: districtId(side, d.rank), citaadel: inner ? districtOf(side, r) : null, open: inner,
  };
}

/** Parcel under a block column, or null on a street, between blocks and on unsurveyed land. */
export function parcelAt(x, z) {
  const side = half(z), bx = Math.floor(x), bz = side === "night" ? Math.floor(z) : mirrorBlock(Math.floor(z));
  const d = survey().byCell.get(cellX(bx) + ":" + cellZ(bz));
  if (!d) return null;
  const u = bx - d.x0, v = bz - d.z0;
  if (u < 0 || v < 0 || u >= DISTRICT_SIZE || v >= DISTRICT_SIZE) return null;
  if ((u >= QUARTER && u < QUARTER + STREET) || (v >= QUARTER && v < QUARTER + STREET)) return null;
  const q = (v < QUARTER ? 0 : 2) + (u < QUARTER ? 0 : 1), lu = u - QUAD_AT[q][0], lv = v - QUAD_AT[q][1], quad = d.quads[q];
  return parcel(side, d, q, quad.turned ? indexIn(quad.plan, lv, lu) : indexIn(quad.plan, lu, lv));
}
/** What the estate asks of the ground: a street of a block, a lot, or nothing. */
export function estateSurface(x, z) {
  const side = half(z), bx = Math.floor(x), bz = side === "night" ? Math.floor(z) : mirrorBlock(Math.floor(z));
  const d = survey().byCell.get(cellX(bx) + ":" + cellZ(bz));
  if (!d || d.first > HALF_TOTAL[side]) return null;
  const u = bx - d.x0, v = bz - d.z0;
  if (u < 0 || v < 0 || u >= DISTRICT_SIZE || v >= DISTRICT_SIZE) return null;
  return (u >= QUARTER && u < QUARTER + STREET) || (v >= QUARTER && v < QUARTER + STREET) ? "street" : "lot";
}
export function parcelById(id) {
  const m = /^([nd])([1-9][0-9]{0,5})$/.exec(String(id));
  if (!m) return null;
  const side = m[1] === "n" ? "night" : "day", serial = Number(m[2]);
  if (serial > HALF_TOTAL[side]) return null;
  const { list } = survey();
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (list[mid].first <= serial) lo = mid; else hi = mid - 1; }
  const d = list[lo];
  let rest = serial - d.first;
  for (let q = 0; q < 4; q++) { if (rest < d.quads[q].count) return parcel(side, d, q, rest); rest -= d.quads[q].count; }
  return null;
}
/** Blocks whose square touches the circle, nearest first. */
export function districtsNear(x, z, radius) {
  const side = half(z), nz = side === "night" ? z : mirrorZ(z), { byCell } = survey(), out = [];
  for (let i = cellX(x - radius); i <= cellX(x + radius); i++)
    for (let j = cellZ(nz - radius); j <= cellZ(nz + radius); j++) {
      const d = byCell.get(i + ":" + j);
      if (!d) continue;
      const dx = Math.max(d.x0 - x, 0, x - d.x0 - DISTRICT_SIZE), dz = Math.max(d.z0 - nz, 0, nz - d.z0 - DISTRICT_SIZE);
      if (Math.hypot(dx, dz) > radius) continue;
      const view = publicDistrict(side, d);
      if (view) out.push({ ...view, far: Math.hypot(dx, dz) });
    }
  return out.sort((a, b) => a.far - b.far || a.rank - b.rank).map(({ far, ...d }) => d);
}
/** Every parcel of a block, in serial order. */
export function districtParcels(id) {
  const m = /^([ND])([0-9]{4,})$/.exec(String(id));
  if (!m) return [];
  const side = m[1] === "N" ? "night" : "day", d = survey().list[Number(m[2]) - 1];
  if (!d) return [];
  const out = [];
  for (let q = 0; q < 4; q++) for (let n = 0; n < d.quads[q].count; n++) { const p = parcel(side, d, q, n); if (p) out.push(p); }
  return out;
}
/** Parcels whose rectangle touches the circle, nearest first. */
export function parcelsNear(x, z, radius) {
  const out = [];
  for (const d of districtsNear(x, z, radius))
    for (const p of districtParcels(d.id)) {
      const far = Math.hypot(Math.max(p.x - x, 0, x - p.x - p.width), Math.max(p.z - z, 0, z - p.z - p.depth));
      if (far <= radius) out.push({ ...p, far });
    }
  return out.sort((a, b) => a.far - b.far || a.serial - b.serial).map(({ far, ...p }) => p);
}
/** Count of parcels per half, zone and size, per Citaadel district, and the reach of every zone in blocks. */
export function estateSummary() {
  const { list } = survey(), out = { total: 0, districts: { night: 0, day: 0 }, halves: {}, citaadel: {}, reach: {} };
  for (const side of HALVES) {
    const zones = Object.fromEntries(ZONES.map((z) => [z.id, { total: 0, humble: 0, reasonable: 0, spacious: 0, paartner: 0 }]));
    for (const d of list) {
      let serial = d.first;
      if (serial > HALF_TOTAL[side]) break;
      out.districts[side]++;
      for (const q of d.quads) {
        const issued = Math.max(0, Math.min(q.count, HALF_TOTAL[side] - serial + 1));
        // A quarter never straddles more than two zones; count it parcel by parcel only at a border or where the half ends.
        const a = zoneOf(side, serial).id, b = issued ? zoneOf(side, serial + issued - 1).id : a;
        if (a === b && issued === q.count) { for (const [size, n] of Object.entries(q.plan.lots)) zones[a][size] += n; zones[a].total += issued; }
        else for (let n = 0; n < issued; n++) { const id = zoneOf(side, serial + n).id; zones[id][sizeIn(q.plan, n)]++; zones[id].total++; }
        serial += q.count;
      }
    }
    out.halves[side] = zones;
    for (const d of list) { if (!d.inner) break; for (let q = 0; q < 4; q++) for (let n = 0; n < d.quads[q].count; n++) { const name = districtOf(side, lot(d, q, n)); out.citaadel[name] = (out.citaadel[name] ?? 0) + 1; } }
    out.total += Object.values(zones).reduce((sum, z) => sum + z.total, 0);
  }
  const far = (d) => Math.hypot(d.i, d.j) * DISTRICT_PITCH;
  for (const z of ZONES) {
    const last = zoneLast(z.id, "night");
    out.reach[z.id] = Math.round(Math.max(...list.filter((d) => d.first <= last && (z.id !== "citaadel" || d.inner)).slice(z.id === "citaadel" ? 0 : -1).map(far)));
  }
  out.open = estateOpen() * 2;
  return out;
}
