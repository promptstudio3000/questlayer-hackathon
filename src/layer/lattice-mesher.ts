// Lattice mesher: the Gotchiverse look. The world is still one block id per
// cell (so mining, building, collision and the server stay unchanged), but a
// block no longer has to be drawn as a cube. Every lattice corner is moved by
// one rule that only reads the eight cells around it:
//
//   corner' = corner + round(material) * net(occupancy) + rough(material) * grain(x, y, z)
//
// round 0 keeps a crisp cube (masonry, planks), round 1 gives the rounded
// "surface net" shape (foliage, boulders), and open natural ground is drawn as
// one continuous faceted hillside instead of stairs. Because the rule is a pure
// function of the corner's neighbourhood, neighbouring faces and chunks always
// agree and the mesh has no cracks. Crystals grow pointed tips, meadows grow
// tufts and flowers, forest floors grow glowing caps: all derived from the same
// cells, nothing extra is stored.
import { BLOCK, CHUNK, HEIGHT, hash, nightFrameZ, regionAt } from "./world";
import { DIAMOND_ORE } from "../../server/layer/expedition-world.mjs";
import { PAD, vIndex, type Bucket } from "./mesher";

export type LatticeBucket = Bucket & { sway?: number[] };
const bucket = (sway = false): LatticeBucket => ({ positions: [], normals: [], colors: [], indices: [], ...(sway ? { sway: [] } : {}) });

const srgb = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const hex = (h: number): [number, number, number] => [srgb(((h >> 16) & 255) / 255), srgb(((h >> 8) & 255) / 255), srgb((h & 255) / 255)];
type RGB = [number, number, number];

/** Vivid Gotchiverse palette (sRGB hex, stored linear for the renderer). */
export const LATTICE_HEX: Record<number, number> = {
  [BLOCK.grass]: 0x4fd684,
  [BLOCK.dirt]: 0x7b55a8,
  [BLOCK.loam]: 0xb98b5c,
  [BLOCK.stone]: 0x8f88c2,
  [BLOCK.sand]: 0xffe09a,
  [BLOCK.water]: 0x2fc4f2,
  [BLOCK.wood]: 0x7a45c9,
  [BLOCK.leaves]: 0x25c79c,
  [BLOCK.snow]: 0xf2f7ff,
  [BLOCK.mud]: 0x4b6f96,
  [BLOCK.crystal]: 0xc56bff,
  [BLOCK.plank]: 0xe8aa58,
  [BLOCK.brick]: 0xb7a2ee,
  [BLOCK.glass]: 0xbdf4ff,
  [BLOCK.lantern]: 0xffdc5a,
  [BLOCK.moss]: 0x57b877,
  [BLOCK.path]: 0xc9aef0,
  [BLOCK.forest]: 0x1fa883,
  [BLOCK.bloom]: 0xff86dc,
  [BLOCK.cactus]: 0x45e07c,
  [BLOCK.rampart]: 0x8554f2,
  [BLOCK.ochre]: 0xf5b763,
  [BLOCK.shale]: 0xa686d8,
  [BLOCK.coral]: 0xff7a9c,
  [BLOCK.harvest]: 0xecd257,
  [BLOCK.ember]: 0xff7430,
  [BLOCK.basalt]: 0x5b4a80,
  [BLOCK.marsh]: 0x45bba2,
  [DIAMOND_ORE]: 0x55f8ee,
  // Alchemica crystals (FUD, FOMO, ALPHA, KEK), see server/layer/world.mjs.
  30: 0x3df06b,
  31: 0xff5a3c,
  32: 0x35e6ff,
  33: 0xb65cff,
};
export const LATTICE_COLORS: Record<number, RGB> = Object.fromEntries(
  Object.entries(LATTICE_HEX).map(([id, h]) => [id, hex(h)]),
);
export const latticeCss = (b: number) => "#" + (LATTICE_HEX[b] ?? 0xffffff).toString(16).padStart(6, "0");

// round: 0 cube … 1 rounded net. rough: irregular grain in blocks.
const SHAPE: Record<number, [number, number]> = {
  [BLOCK.wood]: [0.5, 0.04],
  [BLOCK.leaves]: [0.95, 0.2],
  [BLOCK.crystal]: [0.3, 0.16],
  [BLOCK.plank]: [0.1, 0],
  [BLOCK.brick]: [0.14, 0],
  [BLOCK.glass]: [0, 0],
  [BLOCK.lantern]: [0.34, 0],
  [BLOCK.cactus]: [0.55, 0.05],
  [BLOCK.rampart]: [0.16, 0],
  [BLOCK.coral]: [0.75, 0.2],
  [DIAMOND_ORE]: [0.3, 0.16],
  30: [0.3, 0.16],
  31: [0.3, 0.16],
  32: [0.3, 0.16],
  33: [0.3, 0.16],
};
const GROUND_SHAPE: [number, number] = [1, 0.07];
const ROCK_SHAPE: [number, number] = [0.9, 0.17];
const ROCK = new Set<number>([BLOCK.stone, BLOCK.shale, BLOCK.basalt]);
/** Natural soil and rock: drawn as hillside where the land is open. */
const GROUND = new Set<number>([
  BLOCK.grass, BLOCK.dirt, BLOCK.loam, BLOCK.stone, BLOCK.sand, BLOCK.snow, BLOCK.mud, BLOCK.moss, BLOCK.path,
  BLOCK.forest, BLOCK.bloom, BLOCK.ochre, BLOCK.shale, BLOCK.harvest, BLOCK.ember, BLOCK.basalt, BLOCK.marsh,
]);
/** Turf: the sides of these blocks show the soil underneath. */
const TURF = new Set<number>([BLOCK.grass, BLOCK.forest, BLOCK.bloom, BLOCK.moss, BLOCK.harvest, BLOCK.marsh, BLOCK.snow]);
const CRYSTAL = new Set<number>([BLOCK.crystal, DIAMOND_ORE, 30, 31, 32, 33]);
const GLOW = new Set<number>([BLOCK.lantern, BLOCK.ember, ...CRYSTAL]);
const CLEAR = new Set<number>([BLOCK.water, BLOCK.glass]);
const opaque = (b: number) => b !== BLOCK.air && !CLEAR.has(b);
const shapeOf = (b: number) => SHAPE[b] ?? (ROCK.has(b) ? ROCK_SHAPE : GROUND_SHAPE);

const FACES: [number[], number[], number[], number[], number][] = [
  [[1, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 0.86],
  [[-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 0], 0.86],
  [[0, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], 1],
  [[0, -1, 0], [0, 0, 0], [1, 0, 0], [0, 0, 1], 0.62],
  [[0, 0, 1], [0, 0, 1], [1, 0, 0], [0, 1, 0], 0.93],
  [[0, 0, -1], [0, 0, 0], [0, 1, 0], [1, 0, 0], 0.93],
];
const AO = [0.56, 0.72, 0.87, 1];

const unit = (seed: number, x: number, y: number, z: number) => hash(seed, x + y * 131, z - y * 57) / 4294967296;
function valueNoise(seed: number, x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), u = x - xi, v = z - zi;
  const s = (t: number) => t * t * (3 - 2 * t), a = hash(seed, xi, zi) / 4294967296, b = hash(seed, xi + 1, zi) / 4294967296,
    c = hash(seed, xi, zi + 1) / 4294967296, d = hash(seed, xi + 1, zi + 1) / 4294967296;
  return a + (b - a) * s(u) + (c - a) * s(v) + (a - b - c + d) * s(u) * s(v);
}

// Regional colour: the same block reads differently in each part of the atlas.
type Mood = { turf?: number; leaf?: number; leaf2?: number; flower?: number[]; flora: number };
const MOODS: Record<string, Mood> = {
  city: { leaf: 0x2fd3a6, leaf2: 0xff8fd8, flower: [0xfff27a, 0xff8fd8, 0xffffff], flora: 0.16 },
  portal: { leaf: 0xb07bff, leaf2: 0xff8fd8, flower: [0xc9a2ff, 0xffffff], flora: 0.14 },
  forest: { turf: 0x168f86, leaf: 0x6a3fd0, leaf2: 0x2a6fd6, flower: [0x6ff7ff, 0xc56bff], flora: 0.22 },
  tree: { turf: 0x168f86, leaf: 0x7a3fe0, leaf2: 0xc94fe0, flower: [0x6ff7ff, 0xff7ae0], flora: 0.24 },
  glade: { leaf: 0xff9be3, leaf2: 0xffd0f2, flower: [0xffffff, 0xfff27a, 0xff5fc8], flora: 0.3 },
  fields: { turf: 0x8fd95a, leaf: 0x57c26a, flower: [0xfff27a, 0xffb347], flora: 0.26 },
  steppe: { turf: 0xbfd75a, leaf: 0x8fbf4a, flower: [0xffe27a], flora: 0.2 },
  river: { leaf: 0x34c98f, leaf2: 0x7fe0c0, flower: [0x9fe8ff, 0xffffff], flora: 0.2 },
  lake: { leaf: 0x2fb7c9, flower: [0x9fe8ff, 0xff9be3], flora: 0.16 },
  peak: { leaf: 0x2a8f8a, flower: [0xdfe8ff], flora: 0.06 },
  pass: { leaf: 0x2a8f8a, flower: [0xdfe8ff], flora: 0.08 },
  beyond: { leaf: 0x7f6fe0, flower: [0xb9a8ff], flora: 0.08 },
  dune: { leaf: 0x58d07a, flower: [0xff9b54], flora: 0.035 },
  antenna: { leaf: 0x58d07a, flower: [0x6ff7ff], flora: 0.035 },
  pyramid: { leaf: 0x58d07a, flower: [0xffd36e], flora: 0.035 },
  springs: { leaf: 0xff9b54, flower: [0xffd36e, 0xff7430], flora: 0.07 },
  volcano: { leaf: 0xff7430, flower: [0xffd36e], flora: 0.05 },
  ruins: { leaf: 0x9a7be0, flower: [0xff5a3c, 0xc9a2ff], flora: 0.1 },
  cliff: { leaf: 0x4fb7a0, flower: [0xffffff], flora: 0.08 },
  cave: { leaf: 0x4f9fd0, flower: [0x6ff7ff], flora: 0.1 },
  arena: { leaf: 0x2fd3a6, flower: [0xff5a3c, 0xfff27a], flora: 0.12 },
  beach: { leaf: 0x3fd9a0, leaf2: 0xffb3d9, flower: [0xff9be3, 0xfff27a], flora: 0.05 },
  reef: { leaf: 0x3fd9c9, flower: [0xff7a9c], flora: 0.04 },
  sea: { leaf: 0x3fd9c9, flora: 0 },
  meadow: { leaf: 0x2fd3a6, leaf2: 0x8fe07a, flower: [0xfff27a, 0xffffff, 0xff8fd8], flora: 0.18 },
  // Southern frontiers (expedition biomes).
  wetland: { turf: 0x3fc9a8, leaf: 0x2f9fd0, leaf2: 0x7fe0c0, flower: [0x9fe8ff, 0xffffff], flora: 0.24 },
  crag: { leaf: 0xff9b54, flower: [0xffd36e], flora: 0.06 },
  desert: { leaf: 0x58d07a, flower: [0xff9b54, 0xfff27a], flora: 0.04 },
  southwood: { turf: 0x1fa883, leaf: 0xe0a83f, leaf2: 0xff7a5c, flower: [0xffd36e, 0xff8fd8], flora: 0.24 },
};
const moodCache = new Map<string, Record<string, RGB | RGB[] | number>>();
function moodFor(style: string) {
  let m = moodCache.get(style);
  if (!m) {
    const d = MOODS[style] ?? MOODS.meadow;
    m = {
      turf: d.turf ? hex(d.turf) : 0,
      leaf: hex(d.leaf ?? 0x2fd3a6),
      leaf2: hex(d.leaf2 ?? d.leaf ?? 0x2fd3a6),
      flower: (d.flower ?? [0xffffff]).map(hex),
      flora: d.flora,
    };
    moodCache.set(style, m);
  }
  return m as { turf: RGB | 0; leaf: RGB; leaf2: RGB; flower: RGB[]; flora: number };
}
/** Colour of a block's open top in a region: shared with the far terrain so the two meet without a seam. */
export function latticeTone(b: number, style: string, wx: number, wz: number): RGB {
  const mood = moodFor(style);
  let base = LATTICE_COLORS[b] ?? LATTICE_COLORS[BLOCK.grass];
  if (mood.turf && (b === BLOCK.grass || b === BLOCK.forest)) base = [base[0] + (mood.turf[0] - base[0]) * 0.7, base[1] + (mood.turf[1] - base[1]) * 0.7, base[2] + (mood.turf[2] - base[2]) * 0.7];
  const k = b === BLOCK.water ? 0.86 : 0.86 + 0.26 * valueNoise(3, wx / 21, wz / 21);
  return [base[0] * k, base[1] * k, base[2] * k];
}
/** Canopy colour of a region, for woodland seen from far away. */
export function latticeCanopy(style: string, wx: number, wz: number): RGB {
  const mood = moodFor(style), tone = valueNoise(5, wx / 9, wz / 9) > 0.56 ? mood.leaf2 : mood.leaf, k = 0.8 + 0.2 * valueNoise(3, wx / 21, wz / 21);
  return [tone[0] * k, tone[1] * k, tone[2] * k];
}
/** Style of the land at a world column; south is one of the four frontier belts. */
export type StyleAt = (wx: number, wz: number) => string;
// South of the equator the local realm mirrors the north, region for region.
export const northStyle: StyleAt = (wx, wz) => regionAt(wx, nightFrameZ(wz))?.biome ?? "meadow";

const SIDE = CHUNK + 1;
const cornerXYZ = new Float32Array(SIDE * SIDE * (HEIGHT + 1) * 3);
const cornerStamp = new Uint32Array(SIDE * SIDE * (HEIGHT + 1));
const groundTop = new Int8Array(PAD * PAD);
let epoch = 0;

export type LatticeOptions = { style?: StyleAt; phone?: boolean };

export function meshChunkLattice(vox: Uint8Array, cx: number, cz: number, options: LatticeOptions = {}) {
  const out = { opaque: bucket(), glow: bucket(), clear: bucket(), water: bucket(), flora: bucket(true) };
  const styleAt = options.style ?? northStyle;
  const x0 = cx * CHUNK, z0 = cz * CHUNK;
  const at = (lx: number, y: number, lz: number) => (y < 0 ? BLOCK.stone : y >= HEIGHT ? BLOCK.air : vox[vIndex(lx, y, lz)]);
  epoch = (epoch + 1) >>> 0 || 1;
  // First cell above the natural ground of every column, including the border.
  for (let lz = -1; lz <= CHUNK; lz++)
    for (let lx = -1; lx <= CHUNK; lx++) {
      let y = 0;
      while (y < HEIGHT && GROUND.has(vox[vIndex(lx, y, lz)])) y++;
      groundTop[lx + 1 + (lz + 1) * PAD] = y;
    }
  const G = (lx: number, lz: number) => groundTop[lx + 1 + (lz + 1) * PAD];

  /** Displaced position of the lattice corner (lx, y, lz); returns its offset in cornerXYZ. */
  function corner(lx: number, y: number, lz: number) {
    const i = lx + SIDE * (lz + SIDE * y), o = i * 3;
    if (cornerStamp[i] === epoch) return o;
    cornerStamp[i] = epoch;
    let ox = 0, oy = 0, oz = 0, rough = 0;
    const g00 = G(lx - 1, lz - 1), g10 = G(lx, lz - 1), g01 = G(lx - 1, lz), g11 = G(lx, lz);
    const lo = Math.min(g00, g10, g01, g11), hi = Math.max(g00, g10, g01, g11);
    const wx = x0 + lx, wz = z0 + lz;
    if (y >= lo && y <= hi && hi - lo <= 2) {
      // Open ground: every level of this lattice column meets at the mean height.
      oy = (g00 + g10 + g01 + g11) / 4 - y;
      rough = 0.06;
      const n = (unit(41, wx, 0, wz) - 0.5) * 2;
      oy += n * rough;
    } else {
      let round = 1, count = 0, sx = 0, sy = 0, sz = 0, solidBits = 0;
      for (let k = 0; k < 8; k++) {
        const b = at(lx - 1 + (k & 1), y - 1 + ((k >> 1) & 1), lz - 1 + ((k >> 2) & 1));
        if (opaque(b)) {
          solidBits |= 1 << k;
          const s = shapeOf(b);
          if (s[0] < round) round = s[0];
          if (s[1] > rough) rough = s[1];
          if (s[0] < 0.2) rough = -1; // masonry keeps its line
        }
      }
      if (solidBits !== 0 && solidBits !== 255) {
        for (let k = 0; k < 8; k++)
          for (let axis = 0; axis < 3; axis++) {
            const bit = 1 << axis;
            if (k & bit) continue;
            const j = k | bit;
            if (((solidBits >> k) & 1) === ((solidBits >> j) & 1)) continue;
            // Midpoint of the two cell centres, relative to the corner.
            sx += axis === 0 ? 0 : (k & 1) - 0.5;
            sy += axis === 1 ? 0 : ((k >> 1) & 1) - 0.5;
            sz += axis === 2 ? 0 : ((k >> 2) & 1) - 0.5;
            count++;
          }
        if (count) { ox = (sx / count) * round; oy = (sy / count) * round; oz = (sz / count) * round; }
        if (rough > 0) {
          ox += (unit(11, wx, y, wz) - 0.5) * 2 * rough;
          oy += (unit(12, wx, y, wz) - 0.5) * 1.3 * rough;
          oz += (unit(13, wx, y, wz) - 0.5) * 2 * rough;
        }
      }
    }
    cornerXYZ[o] = lx + ox; cornerXYZ[o + 1] = y + oy; cornerXYZ[o + 2] = lz + oz;
    return o;
  }

  const P = [0, 0, 0, 0];
  function quad(target: LatticeBucket, col: number[][], flip: boolean, flat: boolean) {
    // P holds four corner offsets in winding order.
    const p = cornerXYZ, [a, b, c, d] = P;
    const order = flip ? [b, c, d, b, d, a] : [a, b, c, a, c, d], tint = flip ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
    for (let t = 0; t < 2; t++) {
      const i0 = order[t * 3], i1 = order[t * 3 + 1], i2 = order[t * 3 + 2];
      const ux = p[i1] - p[i0], uy = p[i1 + 1] - p[i0 + 1], uz = p[i1 + 2] - p[i0 + 2];
      const vx = p[i2] - p[i0], vy = p[i2 + 1] - p[i0 + 1], vz = p[i2 + 2] - p[i0 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-5) continue;
      nx /= len; ny /= len; nz /= len;
      const start = target.positions.length / 3;
      for (let k = 0; k < 3; k++) {
        const i = order[t * 3 + k], c3 = col[tint[t * 3 + k]];
        target.positions.push(p[i], p[i + 1], p[i + 2]);
        target.normals.push(nx, ny, nz);
        // A facet catches the light as one plane; ground also brightens with its tilt.
        const k2 = flat ? 0.94 + 0.1 * ny : 1;
        target.colors.push(c3[0] * k2, c3[1] * k2, c3[2] * k2);
      }
      target.indices.push(start, start + 1, start + 2);
    }
  }
  function box(target: LatticeBucket, x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, glow = 1) {
    const s = target.positions.length / 3, hw = w / 2, hd = d / 2;
    const v = [[-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], [-hw, h, -hd], [hw, h, -hd], [hw, h, hd], [-hw, h, hd]];
    const f: [number[], number[]][] = [[[4, 7, 6, 5], [0, 1, 0]], [[0, 4, 5, 1], [0, 0, -1]], [[1, 5, 6, 2], [1, 0, 0]], [[2, 6, 7, 3], [0, 0, 1]], [[3, 7, 4, 0], [-1, 0, 0]]];
    let n = 0;
    for (const [ids, normal] of f) {
      const k = glow * (normal[1] ? 1 : 0.82);
      for (const i of ids) { target.positions.push(x + v[i][0], y + v[i][1], z + v[i][2]); target.normals.push(normal[0], normal[1], normal[2]); target.colors.push(c[0] * k, c[1] * k, c[2] * k); target.sway?.push(0); }
      target.indices.push(s + n, s + n + 1, s + n + 2, s + n, s + n + 2, s + n + 3); n += 4;
    }
  }
  const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const white: RGB = [1, 1, 1];
  const dirtSide = LATTICE_COLORS[BLOCK.dirt], phone = !!options.phone;

  for (let y = 0; y < HEIGHT; y++)
    for (let lz = 0; lz < CHUNK; lz++)
      for (let lx = 0; lx < CHUNK; lx++) {
        const b = vox[vIndex(lx, y, lz)];
        if (b === BLOCK.air) continue;
        const wx = x0 + lx, wz = z0 + lz;
        if (b === BLOCK.water) {
          if (at(lx, y + 1, lz) !== BLOCK.air) continue;
          // One surface quad, pushed half a block under any shore so no gap opens beside sloped land.
          const e = (dx: number, dz: number) => (at(lx + dx, y, lz + dz) === BLOCK.water ? 0 : 0.5);
          const xa = lx - e(-1, 0), xb = lx + 1 + e(1, 0), za = lz - e(0, -1), zb = lz + 1 + e(0, 1), wy = y + 0.86;
          const depth = Math.min(4, y - G(lx, lz) + 1), base = LATTICE_COLORS[BLOCK.water], k = 1.06 - depth * 0.1;
          const s = out.water.positions.length / 3;
          out.water.positions.push(xa, wy, za, xa, wy, zb, xb, wy, zb, xb, wy, za);
          for (let i = 0; i < 4; i++) { out.water.normals.push(0, 1, 0); out.water.colors.push(base[0] * k, base[1] * k, base[2] * k); }
          out.water.indices.push(s, s + 1, s + 2, s, s + 2, s + 3);
          continue;
        }
        const clear = CLEAR.has(b), crystal = CRYSTAL.has(b), ground = GROUND.has(b);
        const target = clear ? out.clear : GLOW.has(b) ? out.glow : out.opaque;
        const style = styleAt(wx, wz), mood = moodFor(style);
        let base = LATTICE_COLORS[b] ?? ([1, 0, 1] as RGB);
        if (mood.turf && (b === BLOCK.grass || b === BLOCK.forest)) base = mix(base, mood.turf, 0.7);
        if (b === BLOCK.leaves) {
          const patch = valueNoise(5, wx / 9, wz / 9);
          base = mix(mood.leaf, mood.leaf2, patch > 0.56 ? 1 : 0);
        }
        // Broad patches of lighter and deeper colour keep large areas from reading as one flat tone.
        // Paving and masonry vary cell by cell so they read as laid stone.
        const laid = b === BLOCK.path || b === BLOCK.brick || b === BLOCK.rampart || b === BLOCK.plank;
        const patchTone = 0.86 + 0.26 * valueNoise(3, wx / 21, wz / 21) + (unit(7, wx, y, wz) - 0.5) * (laid ? 0.2 : 0.07);
        for (const [n, o, u, v, shade] of FACES) {
          const nb = at(lx + n[0], y + n[1], lz + n[2]);
          if (opaque(nb) || (clear && nb === b)) continue;
          const top = n[1] === 1, sideFace = n[1] === 0;
          const ao: number[] = [], col: number[][] = [];
          let flatGround = false, i = 0;
          for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
            const qx = lx + o[0] + a * u[0] + c * v[0], qy = y + o[1] + a * u[1] + c * v[1], qz = lz + o[2] + a * u[2] + c * v[2];
            if (clear) {
              const oo = (qx + SIDE * (qz + SIDE * qy)) * 3;
              cornerStamp[oo / 3] = 0; cornerXYZ[oo] = qx; cornerXYZ[oo + 1] = qy; cornerXYZ[oo + 2] = qz; P[i] = oo;
            } else P[i] = corner(qx, qy, qz);
            const su = a ? 1 : -1, sv = c ? 1 : -1, fx = lx + n[0], fy = y + n[1], fz = lz + n[2];
            // Only built or grown things darken the ground beside them; land does not shade land.
            const occ = (bb: number) => (ground && top ? opaque(bb) && !GROUND.has(bb) : opaque(bb)) ? 1 : 0;
            const s1 = occ(at(fx + su * u[0], fy + su * u[1], fz + su * u[2]));
            const s2 = occ(at(fx + sv * v[0], fy + sv * v[1], fz + sv * v[2]));
            const cr = occ(at(fx + su * u[0] + sv * v[0], fy + su * u[1] + sv * v[1], fz + su * u[2] + sv * v[2]));
            const level = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
            ao.push(level);
            let tone = base;
            if (sideFace && TURF.has(b)) tone = mix(dirtSide, base, 0.12);
            const k = (GLOW.has(b) ? 1 : shade * AO[level]) * (crystal ? 0.92 + 0.3 * unit(17, qx + x0, qy, qz + z0) : patchTone);
            col.push([tone[0] * k, tone[1] * k, tone[2] * k]);
            i++;
          }
          if (ground && top) flatGround = true;
          const flip = clear ? ao[0] + ao[2] < ao[1] + ao[3] : ((wx + y + wz) & 1) === 1;
          quad(target, col, flip, flatGround);
          if (clear) for (let k = 0; k < 4; k++) cornerStamp[P[k] / 3] = 0;

          if (!top || nb !== BLOCK.air) continue;
          const p = cornerXYZ, cxm = (p[P[0]] + p[P[1]] + p[P[2]] + p[P[3]]) / 4, cym = (p[P[0] + 1] + p[P[1] + 1] + p[P[2] + 1] + p[P[3] + 1]) / 4, czm = (p[P[0] + 2] + p[P[1] + 2] + p[P[2] + 2] + p[P[3] + 2]) / 4;
          const r = unit(23, wx, y, wz);
          if (crystal) {
            // A crystal block open to the sky grows a point; its neighbours lean with it.
            const tall = 0.55 + 1.25 * unit(29, wx, y, wz), lean = 0.34;
            const ax = cxm + (unit(31, wx, y, wz) - 0.5) * lean, az = czm + (unit(37, wx, y, wz) - 0.5) * lean, ay = cym + tall;
            const s = out.glow.positions.length / 3, tip = mix(base, white, 0.45);
            for (let k = 0; k < 4; k++) {
              const i0 = P[k], i1 = P[(k + 1) % 4];
              const ux = p[i1] - p[i0], uy = p[i1 + 1] - p[i0 + 1], uz = p[i1 + 2] - p[i0 + 2], vx = ax - p[i0], vy = ay - p[i0 + 1], vz = az - p[i0 + 2];
              let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
              const kk = 0.78 + 0.22 * ((k * 37 + wx) & 1);
              out.glow.positions.push(p[i0], p[i0 + 1], p[i0 + 2], p[i1], p[i1 + 1], p[i1 + 2], ax, ay, az);
              out.glow.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
              out.glow.colors.push(base[0] * kk, base[1] * kk, base[2] * kk, base[0] * kk, base[1] * kk, base[2] * kk, tip[0], tip[1], tip[2]);
              out.glow.indices.push(s + k * 3, s + k * 3 + 1, s + k * 3 + 2);
            }
            continue;
          }
          if (!ground || at(lx, y + 2, lz) !== BLOCK.air) continue;
          const lush = b === BLOCK.grass || b === BLOCK.forest || b === BLOCK.bloom || b === BLOCK.marsh || b === BLOCK.moss || b === BLOCK.harvest;
          const density = lush ? mood.flora * (phone ? 0.55 : 1) : b === BLOCK.ochre || b === BLOCK.loam ? 0.02 : 0;
          if (r >= density) continue;
          const kind = unit(43, wx, y, wz);
          if ((b === BLOCK.forest || style === "forest" || style === "tree" || style === "cave") && kind < 0.14) {
            // Glowing cap on a pale stem.
            const capTone = mood.flower[Math.floor(unit(47, wx, y, wz) * mood.flower.length)], h = 0.28 + 0.3 * unit(53, wx, y, wz);
            box(out.opaque, cxm, cym - 0.05, czm, 0.12, h + 0.05, 0.12, [0.82, 0.8, 0.9]);
            box(out.glow, cxm, cym + h, czm, 0.46, 0.16, 0.46, capTone);
            continue;
          }
          // Tuft: a few pointed blades that sway from the root. One in six carries a flower head.
          const tall = b === BLOCK.harvest, h = tall ? 0.75 + 0.4 * kind : 0.3 + 0.42 * kind, turn = unit(61, wx, y, wz) * Math.PI * 2;
          const flower = kind > 0.84 && mood.flower.length ? mood.flower[Math.floor(unit(67, wx, y, wz) * mood.flower.length)] : null;
          const root = mix(base, [0, 0, 0], 0.25), tipTone = tall ? ([1, 0.82, 0.25] as RGB) : mix(base, [0.85, 1, 0.45], 0.42);
          const blades = tall ? 4 : 3, F = out.flora;
          for (let blade = 0; blade < blades; blade++) {
            const ang = turn + blade * 2.2, reach = 0.1 + 0.22 * unit(71 + blade, wx, y, wz), bh = h * (0.7 + 0.3 * unit(73 + blade, wx, y, wz));
            const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz * 0.075, pz = dx * 0.075, s = F.positions.length / 3;
            const bx = cxm + dx * 0.08, bz = czm + dz * 0.08;
            F.positions.push(bx - px, cym - 0.05, bz - pz, bx + px, cym - 0.05, bz + pz, bx + dx * reach, cym + bh, bz + dz * reach);
            F.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
            F.colors.push(root[0], root[1], root[2], root[0], root[1], root[2], tipTone[0], tipTone[1], tipTone[2]);
            F.sway!.push(0, 0, bh);
            F.indices.push(s, s + 1, s + 2);
          }
          if (flower) {
            // Flower head: a small four-sided bud on top of the tallest blade.
            const top = cym + h + 0.1, r = 0.11, s = F.positions.length / 3;
            F.positions.push(cxm - r, top, czm, cxm, top, czm - r, cxm + r, top, czm, cxm, top, czm + r, cxm, top + 0.14, czm, cxm, top - 0.16, czm);
            for (let k = 0; k < 6; k++) { F.normals.push(0, 1, 0); const t = k === 5 ? root : k === 4 ? mix(flower, white, 0.5) : flower; F.colors.push(t[0], t[1], t[2]); F.sway!.push(h); }
            F.indices.push(s, s + 4, s + 1, s + 1, s + 4, s + 2, s + 2, s + 4, s + 3, s + 3, s + 4, s, s, s + 1, s + 5, s + 1, s + 2, s + 5, s + 2, s + 3, s + 5, s + 3, s, s + 5);
          }
        }
      }
  // Vertices leave in world coordinates, so every chunk can share one batched mesh and
  // shaders read the world position without a per-chunk matrix.
  for (const b of Object.values(out)) { const p = b.positions; for (let i = 0; i < p.length; i += 3) { p[i] += x0; p[i + 2] += z0; } }
  return out;
}

/**
 * Height of the drawn ground at a point, for anything that should stand on the
 * hillside instead of on the collision stairs. `groundOf` is the first cell
 * above natural ground in a column (the engine reads it from loaded chunks).
 */
export function latticeGroundY(x: number, z: number, groundOf: (wx: number, wz: number) => number) {
  const fx = Math.floor(x), fz = Math.floor(z), u = x - fx, v = z - fz;
  const g: number[] = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) g.push(groundOf(fx + dx, fz + dz));
  const cornerY = (ix: number, iz: number) => {
    const a = g[ix + iz * 3], b = g[ix + 1 + iz * 3], c = g[ix + (iz + 1) * 3], d = g[ix + 1 + (iz + 1) * 3];
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d), own = g[4];
    return hi - lo <= 2 && own >= lo && own <= hi ? (a + b + c + d) / 4 : own;
  };
  const y00 = cornerY(0, 0), y10 = cornerY(1, 0), y01 = cornerY(0, 1), y11 = cornerY(1, 1);
  return y00 + (y10 - y00) * u + (y01 - y00) * v + (y00 - y10 - y01 + y11) * u * v;
}
export const isLatticeGround = (b: number) => GROUND.has(b);
