// Read only public topography, place names, architecture and trail signs.
// No contact data, identifiers of contributors or address fields.
import { extract } from "./plzen-pbf.mjs";
import { local } from "../src/map-lab/footprints.ts";
import fs from "node:fs";
import { gzipSync } from "node:zlib";
const [, , source, target] = process.argv;
const out = [],
  land = [],
  wanted = new Set(),
  paths = new Map(),
  rels = [];
function kind(t) {
  const b = t.building || t["building:part"],
    n = t.natural,
    h = t.historic;
  if (
    t.access === "private" ||
    t.disused === "yes" ||
    t.location === "underground"
  )
    return;
  if (t.information === "guidepost") return "guide";
  if (n === "peak" || n === "saddle") return n;
  if (
    ["cliff", "rock", "stone", "bare_rock", "arch", "cave_entrance"].includes(n)
  )
    return n;
  if (t.tourism === "viewpoint") return "view";
  if (
    b === "cathedral" ||
    b === "church" ||
    b === "chapel" ||
    b === "synagogue" ||
    b === "basilica" ||
    b === "mosque"
  )
    return b;
  if (
    b === "tower" ||
    t.man_made === "tower" ||
    t.man_made === "water_tower" ||
    t.man_made === "lighthouse" ||
    t.man_made === "bell_tower" ||
    t["tower:type"]
  )
    return "tower";
  if (
    h === "castle" ||
    b === "castle" ||
    t.castle_type === "stately" ||
    b === "palace"
  )
    return "castle";
  if (h === "ruins" || b === "ruins" || t.ruins === "yes") return "ruins";
  if (b === "monastery" || t.amenity === "monastery" || h === "monastery")
    return "monastery";
  if (t.amenity === "place_of_worship" && t.name) return "sanctuary";
  if (
    t.amenity === "townhall" ||
    t.amenity === "theatre" ||
    t.tourism === "museum" ||
    t.tourism === "gallery"
  )
    return t.amenity || t.tourism;
  if (
    h === "monument" ||
    h === "city_gate" ||
    h === "fort" ||
    h === "citywalls" ||
    h === "manor" ||
    h === "wayside_shrine" ||
    t.man_made === "obelisk"
  )
    return h || "monument";
  if (
    t.name &&
    (t.heritage ||
      t["ref:uzsk"] ||
      (t["ref:ruian:building"] && t.wikidata) ||
      t.tourism === "attraction" ||
      h === "memorial" ||
      h === "building" ||
      t.man_made === "windmill")
  )
    return "sight";
  if (
    t.name &&
    [
      "city",
      "town",
      "village",
      "suburb",
      "quarter",
      "neighbourhood",
      "hamlet",
      "locality",
      "square",
    ].includes(t.place)
  )
    return t.place;
  if (t.name && t.waterway === "river") return "river";
  if (t.natural === "water" || t.landuse === "reservoir") return "water";
  if (t.landuse === "forest" || t.natural === "wood") return "wood";
  if (t.leisure === "park" || t.leisure === "garden") return "park";
  if (["path", "footway", "steps", "track"].includes(t.highway)) return "path";
}
function info(k, t) {
  const n = (t["name:cs"] || t.name || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  const value = (x) =>
    parseFloat(String(x || 0).replace(",", ".")) || undefined;
  return {
    k,
    n,
    h: value(t.height),
    e: value(t.ele),
    b: t.building || t["building:part"],
    p:
      t["tower:type"] ||
      t.castle_type ||
      t["tower:construction"] ||
      t["roof:shape"],
    w: t.wikidata,
    r: value(t["roof:height"]),
  };
}
const terrain = new Set(["wood", "water", "park", "path"]);
const { nodes, stats } = extract(source, local, false, {
  relation(id, t, ways) {
    const k = kind(t);
    if (
      !k ||
      terrain.has(k) ||
      !ways.length ||
      ways.length > 500 ||
      (!t.name && k !== "castle" && k !== "cathedral")
    )
      return;
    for (const w of ways) wanted.add(w);
    rels.push({ id: "r" + id, ...info(k, t), ways });
  },
  way(id, t, refs) {
    const k = kind(t);
    if ((!k && !wanted.has(id)) || refs.length < 2) return false;
    paths.set(id, {
      id,
      k,
      refs,
      data: k && !terrain.has(k) ? info(k, t) : null,
    });
    return true;
  },
  node(id, pos, t) {
    const k = kind(t);
    if (
      !k ||
      terrain.has(k) ||
      (!t.name &&
        ![
          "rock",
          "stone",
          "arch",
          "guide",
          "tower",
          "monument",
          "ruins",
          "cave_entrance",
        ].includes(k))
    )
      return;
    out.push({ id: "n" + id, ...info(k, t), x: pos[0], z: pos[1] });
  },
});
const coords = (refs) => refs.map((n) => nodes.get(n)).filter(Boolean);
function save(data, g) {
  if (!g.length) return;
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity;
  for (const [x, z] of g) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, z);
    b = Math.max(b, z);
  }
  const len = Math.max(r - l, b - t);
  if (len > 45000 && data.k !== "cliff") return;
  const rec = {
    ...data,
    x: Math.round((l + r) / 2),
    z: Math.round((t + b) / 2),
    dx: r - l,
    dz: b - t,
  };
  if (
    [
      "cliff",
      "rock",
      "bare_rock",
      "tower",
      "church",
      "cathedral",
      "castle",
      "ruins",
      "chapel",
      "monastery",
      "synagogue",
      "townhall",
      "basilica",
      "citywalls",
      "fort",
      "city_gate",
    ].includes(data.k) &&
    g.length <= 2000
  )
    rec.g = g.flat();
  out.push(rec);
}
for (const { id, k, refs, data } of paths.values()) {
  if (!k) continue;
  const g = coords(refs);
  if (terrain.has(k)) {
    if (
      (k === "path" && g.length > 1) ||
      (g.length >= 4 && refs[0] === refs.at(-1))
    )
      land.push([k, g.flat()]);
  } else save({ id, ...data }, g);
}
for (const { ways, ...r } of rels) {
  const g = ways.flatMap((w) => coords(paths.get(w)?.refs || []));
  if (!g.length) continue;
  const i = out.length;
  save(r, g);
  if (out[i]) delete out[i].g;
}
console.log("Prepared", out.length, land.length);
for (const [name, data] of [
  ["land", land],
  ["features", out],
])
  fs.writeFileSync(
    target + "." + name + ".gz",
    gzipSync(JSON.stringify({ sha: stats.sha256, data }), { level: 3 }),
  );
