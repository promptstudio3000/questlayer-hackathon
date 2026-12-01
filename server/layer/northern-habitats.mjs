import { researchStations } from "./northern-fieldwork.mjs";
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const mountains = new Set(["pipes", "shelter", "observatory", "cairn"]);
const wet = new Set(["coral", "wreck", "buoy", "beacon"]);
const forests = new Set(["mushroom", "bloom"]);
const volcanic = new Set(["vent", "obsidian"]);
export function habitatSurface(base, s, dx, dz, radius, B) {
  const strength =
    smooth((68 - radius) / 16) *
    smooth((Math.hypot(dx + 32.5, dz + 4.5) - 19) / 8);
  if (!strength) return base;
  const wave = Math.sin(dx * 0.21 + dz * 0.08),
    swell = Math.cos(dz * 0.15 - dx * 0.09);
  let h = 14,
    top = B.grass,
    biome = "meadow";
  if (wet.has(s.form)) {
    const bank = (dz + Math.sin(dx * 0.084) * 6) / 7;
    h = 9 + Math.min(7, Math.abs(bank + 1) * 1.4) + swell * 0.72;
    top = s.form === "coral" && h < 11 ? B.coral : B.sand;
    biome = "wetland";
  } else if (
    mountains.has(s.form) ||
    s.form === "arch" ||
    s.form === "stalactite"
  ) {
    const ridge = Math.max(
      0,
      1 - Math.abs(dz + 27 + Math.sin(dx * 0.1) * 7) / 19,
    );
    const lower = Math.max(
      0,
      1 - Math.abs(dx - 28 + Math.cos(dz * 0.12) * 5) / 17,
    );
    const summits = 4 + 12 * Math.abs(Math.cos(dx * 0.094 + swell * 0.24));
    h =
      15 +
      Math.floor((ridge * summits) / 2) * 2 +
      lower * 7 +
      (wave + swell) * 1.55;
    top =
      h > 27 && mountains.has(s.form)
        ? B.snow
        : h > 20
          ? B.shale
          : s.form === "stalactite"
            ? B.basalt
            : B.stone;
    biome = "crag";
  } else if (
    s.form === "harvester" ||
    s.form === "grass" ||
    s.form === "mill"
  ) {
    const furrow = Math.floor((dx * 0.6 + dz) / 3);
    const channels = Math.abs(Math.sin((dx + 4) * 0.129));
    h =
      s.form === "mill"
        ? 10.3 + smooth((channels - 0.16) / 0.4) * 5
        : 14 + (furrow % 4 === 0 ? -1 : 0) + Math.sin(dx * 0.05) * 1.5;
    top =
      s.form === "mill"
        ? B.marsh
        : furrow % 4 === 0
          ? B.mud
          : furrow % 4 === 2
            ? B.harvest
            : B.moss;
  } else if (forests.has(s.form)) {
    h = 14 + swell * 2 + wave * 1.5;
    top =
      s.form === "mushroom"
        ? B.forest
        : Math.sin(dx * 0.28 + dz * 0.12) > 0.32
          ? B.bloom
          : B.moss;
    biome = "forest";
  } else if (volcanic.has(s.form)) {
    const bowl = Math.max(0, 1 - Math.hypot(dx - 23, dz + 19) / 16);
    const terraces = Math.max(0, 1 - Math.abs(dz + 34 + wave * 6) / 20);
    h =
      14 +
      Math.floor(terraces * (s.form === "obsidian" ? 7 : 3)) * 2 -
      bowl * 2 +
      wave;
    top = bowl > 0.55 ? B.ember : h > 20 ? B.shale : B.basalt;
    biome = "crag";
  } else if (s.form === "still" || s.form === "pyramid") {
    h =
      16 +
      Math.pow(0.5 + 0.5 * Math.sin(dx * 0.093 + dz * 0.14), 2) * 7 +
      swell;
    top = h > 20 ? B.ochre : B.sand;
    biome = "desert";
  } else if (s.form === "ribs") {
    h =
      14 + Math.min(6, Math.abs(Math.sin(dx * 0.12 - dz * 0.052)) * 6) + swell;
    top = wave > 0.4 ? B.ochre : B.shale;
    biome = "crag";
  }
  return {
    height: Math.round(base.height + (h - base.height) * strength),
    top: strength > 0.3 ? top : base.top,
    biome: strength > 0.3 ? biome : base.biome,
  };
}
// Index native solid scenery by chunk. Trunks, ore needles and coral beds belong
// to the collision world and remain consistent in the renderer and ground query.
const locations = new Map();
function indexPoint(s, x, z, seed) {
  const r = 3,
    point = { s, x, z, seed };
  for (let cx = Math.floor((x - r) / 32); cx <= Math.floor((x + r) / 32); cx++)
    for (
      let cz = Math.floor((z - r) / 32);
      cz <= Math.floor((z + r) / 32);
      cz++
    ) {
      const k = cx + ":" + cz;
      if (!locations.has(k)) locations.set(k, []);
      locations.get(k).push(point);
    }
}
for (const s of researchStations) {
  let random = (s.regionId.length * 1051 + s.stone) >>> 0;
  const next = () => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return random / 4294967296;
  };
  for (let i = 0; i < 95; i++) {
    const dx = Math.floor(next() * 112 - 56),
      dz = Math.floor(next() * 103 - 55);
    if (
      Math.hypot(dx, dz) > 56 ||
      Math.hypot(dx, dz) < 12 ||
      Math.hypot(dx + 32, dz + 4) < 23
    )
      continue;
    indexPoint(s, Math.floor(s.x) + dx, Math.floor(s.z) + dz, i);
  }
}
export function studyFeatures(x0, z0, x1, z1, put, ground, groundAt, B) {
  const visited = new Set();
  for (let cx = Math.floor(x0 / 32); cx <= Math.floor((x1 - 1) / 32); cx++)
    for (let cz = Math.floor(z0 / 32); cz <= Math.floor((z1 - 1) / 32); cz++)
      for (const p of locations.get(cx + ":" + cz) ?? []) {
        if (visited.has(p)) continue;
        visited.add(p);
        const { s, x, z, seed } = p,
          v = ground(x + 0.5, z + 0.5);
        if (!v || v.line < 5.8) continue;
        const h = groundAt(x, z).height + 1;
        const block = (dx, y, dz, id) => {
          const px = x + dx,
            pz = z + dz;
          if (px >= x0 && px < x1 && pz >= z0 && pz < z1 && y < 45)
            put(px, y, pz, id);
        };
        if (forests.has(s.form)) {
          const tall = 4 + (seed % 3);
          for (let j = 0; j < tall; j++) block(0, h + j, 0, B.wood);
          for (let dx = -2; dx <= 2; dx++)
            for (let dz = -2; dz <= 2; dz++)
              if (Math.abs(dx) + Math.abs(dz) < 4) {
                block(
                  dx,
                  h + tall - 1,
                  dz,
                  s.form === "mushroom" ? B.bloom : B.leaves,
                );
                if (Math.abs(dx) + Math.abs(dz) < 3)
                  block(
                    dx,
                    h + tall,
                    dz,
                    seed % 3 === 0 ? B.crystal : B.leaves,
                  );
              }
        } else if (
          s.form === "harvester" ||
          s.form === "grass" ||
          s.form === "mill"
        ) {
          for (let i = 0; i < 4; i++) {
            if (ground(x + 0.5 + i, z + 0.5)?.line < 4) break;
            const y = groundAt(x + i, z).height + 1;
            block(i, y, 0, s.form === "mill" ? B.marsh : B.harvest);
            if (i % 2 === 0)
              block(i, y + 1, 0, s.form === "mill" ? B.moss : B.harvest);
          }
        } else if (wet.has(s.form)) {
          if (s.form === "coral") {
            block(0, h, 0, B.coral);
            block(0, h + 1, 0, B.coral);
            block(1, h + 1, 0, B.coral);
            block(1, h + 2, 0, seed % 4 === 0 ? B.crystal : B.coral);
          } else if (seed % 3 === 0)
            for (let j = 0; j < 2 + (seed % 3); j++)
              block(0, h + j, 0, j === 0 ? B.wood : B.marsh);
        } else if (
          s.form === "pyramid" ||
          s.form === "still" ||
          s.form === "ribs"
        ) {
          if (seed % 3 === 0) {
            block(0, h, 0, B.ochre);
            block(1, h, 0, B.ochre);
            block(0, h + 1, 0, s.form === "ribs" ? B.shale : B.sand);
          }
        } else {
          const tall = 2 + (seed % 4);
          for (let j = 0; j < tall; j++) {
            block(
              0,
              h + j,
              0,
              j === tall - 1 && s.form === "observatory"
                ? B.crystal
                : volcanic.has(s.form)
                  ? B.basalt
                  : B.shale,
            );
            if (j < tall - 2)
              block(1, h + j, 0, volcanic.has(s.form) ? B.basalt : B.stone);
          }
          if (h + tall > 26 && mountains.has(s.form))
            block(0, h + tall, 0, B.snow);
        }
      }
}
