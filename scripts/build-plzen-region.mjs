// Prepare one Czech extract in a separate process to limit peak memory.
// Keep the original survey and the ODbL database separate.
import { mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { extract } from "./plzen-pbf.mjs";
import { cellAt, local, tileBounds } from "../src/map-lab/footprints.ts";
import city from "../src/map-lab/city/manifest.json" with { type: "json" };
import { districtsByExtract } from "./czech-districts.mjs";
const [, , slug, input, destination, roadsOutput] = process.argv;
const targets = districtsByExtract[slug];
if (!Array.isArray(targets) || !input || !destination)
  throw Error(
    "Usage: node scripts/build-plzen-region.mjs <region> <input.osm.pbf> <staging-directory> [roads.json]",
  );
const out = resolve(destination);
const { nodes, ways, admin, multis, points, stats } = extract(input, local);
if (!stats.sourceDate || !stats.relations)
  throw Error("Missing dated PBF extract");
const sources = [];
function record(stats, name) {
  sources.push({
    date: stats.sourceDate,
    sha256: stats.sha256,
    bytes: stats.bytes,
    url:
      "https://download.geofabrik.de/europe/czech-republic/" +
      name +
      "/" +
      name +
      "-latest.osm.pbf",
  });
}
record(stats, slug);
// Some Geofabrik extracts clip the shared Děčín and Litoměřice border.
// Restore real members, including cross-border buildings, before testing
// ownership. Only district polygons of the primary extract can emit cells.
let neighbour;
if (slug === "ustecky") {
  const match = readdirSync(dirname(input)).filter((f) =>
    /^liberecky-(latest|[0-9]{6})[.]osm[.]pbf$/.test(f),
  );
  if (match.length !== 1) throw Error("Need one neighbouring Liberec extract");
  const extra = extract(join(dirname(input), match[0]), local);
  if (!extra.stats.sourceDate || extra.stats.sourceDate !== stats.sourceDate)
    throw Error("Inconsistent Liberec boundary snapshot");
  neighbour = { slug: "liberecky", sha256: extra.stats.sha256 };
  for (const [id, p] of extra.nodes) if (p && !nodes.get(id)) nodes.set(id, p);
  for (const [id, w] of extra.ways) if (!ways.has(id)) ways.set(id, w);
  for (const [list, more] of [
    [admin, extra.admin],
    [multis, extra.multis],
    [points, extra.points],
  ]) {
    const known = new Set(list.map((r) => r.id));
    for (const r of more) if (!known.has(r.id)) list.push(r);
  }
}
const inside = (p, ring) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i],
      [u, v] = ring[j];
    if (y > p[1] !== v > p[1] && p[0] < ((u - x) * (p[1] - y)) / (v - y) + x)
      yes = !yes;
  }
  return yes;
};
function stitch(ids) {
  const pool = ids.map((id) => ways.get(id)?.refs).filter((a) => a?.length > 1);
  const rings = [];
  let incomplete = ids.length - pool.length;
  while (pool.length) {
    const chain = [...pool.pop()];
    while (chain.at(-1) !== chain[0]) {
      const end = chain.at(-1);
      const i = pool.findIndex((a) => a[0] === end || a.at(-1) === end);
      if (i < 0) break;
      const [way] = pool.splice(i, 1);
      if (way[0] === end) chain.push(...way.slice(1));
      else chain.push(...way.slice(0, -1).reverse());
    }
    const r = chain.slice(0, -1).map((id) => nodes.get(id));
    if (chain.at(-1) === chain[0] && r.length >= 3 && r.every(Boolean))
      rings.push(r);
    else incomplete++;
  }
  return { rings, incomplete };
}
function boundary(r) {
  const a = stitch(r.outer),
    b = stitch(r.inner);
  if (!a.rings.length || a.incomplete || b.incomplete) return null;
  const all = a.rings.flat(),
    xx = all.map((p) => p[0]),
    yy = all.map((p) => p[1]);
  const x0 = Math.min(...xx),
    x1 = Math.max(...xx),
    y0 = Math.min(...yy),
    y1 = Math.max(...yy);
  // Crossing-number index by horizontal strips. Exact point tests need only
  // a few edges even for the full northern and southern district polygons.
  const bins = new Map();
  for (const ring of [...a.rings, ...b.rings]) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x, y] = ring[i],
        [u, v] = ring[j];
      if (y === v) continue;
      const lo = Math.floor(Math.min(y, v) / 3000),
        hi = Math.floor(Math.max(y, v) / 3000);
      for (let h = lo; h <= hi; h++) {
        if (!bins.has(h)) bins.set(h, []);
        bins.get(h).push([x, y, v, (u - x) / (v - y)]);
      }
    }
  }
  const has = ([x, y]) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    let odd = false;
    for (const [x0, y0, y1, k] of bins.get(Math.floor(y / 3000)) ?? []) {
      if (y0 > y !== y1 > y && x < x0 + (y - y0) * k) odd = !odd;
    }
    return odd;
  };
  return {
    name: r.t.name,
    id: r.id,
    has,
    box: [x0, y0, x1, y1],
    centre: nodes.get(r.centre),
    rings: [...a.rings, ...b.rings],
  };
}
const prague =
  admin.find(
    (r) => +r.t.admin_level === 4 && /^(hlavní město )?Praha$/i.test(r.t.name),
  ) ?? admin.find((r) => r.t.name === "Praha");
console.log(
  "Available districts",
  admin
    .filter(
      (r) =>
        +r.t.admin_level === 5 ||
        (r.t.name.includes("Praha") && +r.t.admin_level !== 8),
    )
    .map((r) => [r.t.name, r.t.admin_level, r.id]),
);
const districts = targets.map((name) => {
  const r =
    name === "Praha"
      ? prague
      : admin.find(
          (r) =>
            +r.t.admin_level === 5 && r.t.name.replace(/^okres /i, "") === name,
        );
  if (!r) throw Error("Missing district " + name);
  const d = boundary(r);
  if (!d) throw Error("Incomplete district " + name);
  return { ...d, name };
});
const district = (p) => districts.find((d) => d.has(p));
// An adjacent extract can include a whole boundary but omit its centre.
// Its first vertex can lie on the county line. Use an interior scan-line
// midpoint so that a border municipality has exactly one owner.
function interior(m) {
  let width = 0,
    point;
  for (const f of [0.5, 0.25, 0.75, 0.125, 0.875]) {
    const y = m.box[1] + (m.box[3] - m.box[1]) * f;
    const cuts = [];
    for (const ring of m.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x0, y0] = ring[j],
          [x1, y1] = ring[i];
        if (y0 > y !== y1 > y)
          cuts.push(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0));
      }
    }
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i += 2) {
      const w = cuts[i] - cuts[i - 1];
      if (w > width) {
        width = w;
        point = [(cuts[i] + cuts[i - 1]) / 2, y];
      }
    }
  }
  if (!point || !m.has(point)) throw Error("No interior for " + m.name);
  return point;
}
const municipalities = [];
for (const r of admin.filter((r) => +r.t.admin_level === 8)) {
  const m = boundary(r);
  if (!m) continue;
  let pos = m.centre;
  if (!pos || !m.has(pos)) {
    pos = points.find((p) => p.name === r.t.name && m.has(p.pos))?.pos;
    if (!pos) pos = interior(m);
  }
  const d = district(pos);
  if (d && d.name !== "Praha")
    municipalities.push({ ...m, centre: pos, district: d.name });
}
const capital = districts.find((d) => d.name === "Praha");
if (capital)
  municipalities.push({
    ...capital,
    district: "Praha",
    centre:
      capital.centre ??
      points.find((p) => p.name === "Praha" && capital.has(p.pos))?.pos ??
      local([14.42076, 50.08701]).map((n) => Math.round(n * 10)),
  });
console.log(
  "Municipalities",
  targets.map((name) => [
    name,
    municipalities.filter((m) => m.district === name).length,
  ]),
);
const bucket = new Map(),
  catalog = new Map();
for (const m of municipalities) {
  const [x, y, u, v] = m.box;
  for (let i = Math.floor(x / 20000); i <= Math.floor(u / 20000); i++)
    for (let j = Math.floor(y / 20000); j <= Math.floor(v / 20000); j++) {
      const k = i + "_" + j;
      if (!bucket.has(k)) bucket.set(k, []);
      bucket.get(k).push(m);
    }
  catalog.set(m.id, {
    name: m.name,
    district: m.district,
    id: m.id,
    centre: m.centre,
    n: 0,
    keys: new Set(),
    best: Infinity,
  });
}
const find = (p) =>
  bucket
    .get(Math.floor(p[0] / 20000) + "_" + Math.floor(p[1] / 20000))
    ?.find((m) => m.has(p));
const metres = (p) => p.map((c) => c / 10);
const tiles = new Map(),
  covered = new Set();
const total = {
  skippedCity: 0,
  invalid: 0,
  unknownMunicipality: 0,
  height: 0,
  levels: 0,
  estimated: 0,
  taggedRoofs: 0,
  trees: 0,
  lights: 0,
};
const numbers = Object.fromEntries(
  targets.map((name) => [name, { buildings: 0, tiles: new Set() }]),
);
function count(m, p, k, n = 1) {
  if (!m) {
    total.unknownMunicipality += n;
    return;
  }
  const rec = catalog.get(m.id);
  rec.keys.add(k);
  rec.n += n;
  const distance = (p[0] - m.centre[0]) ** 2 + (p[1] - m.centre[1]) ** 2;
  if (distance < rec.best) {
    rec.best = distance;
    rec.key = k;
    rec.pos = p;
  }
}
function clean(ring) {
  const r = ring.filter(
    (p, i) =>
      p && (i === 0 || p[0] !== ring[i - 1][0] || p[1] !== ring[i - 1][1]),
  );
  if (r.length > 1 && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1])
    r.pop();
  return r;
}
const signed = (ring) =>
  ring.reduce((acc, [x, y], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    return acc + x * v - y * u;
  }, 0);
const amount = (v) => {
  const s = String(v ?? "")
    .trim()
    .replace(",", ".");
  return /^\d+(\.\d+)?\s*m?$/.test(s) ? parseFloat(s) : 0;
};
const limit = (v, a, b) => Math.max(a, Math.min(v, b));
function encode(id, outer, holes, t) {
  const r = clean(outer);
  const area = Math.abs(signed(r)) / 200;
  if (r.length < 3 || area < 1 || r.length > 4096) {
    total.invalid++;
    return;
  }
  const xs = r.map((p) => p[0]),
    ys = r.map((p) => p[1]);
  const pos = [
    Math.round((Math.min(...xs) + Math.max(...xs)) / 2),
    Math.round((Math.min(...ys) + Math.max(...ys)) / 2),
  ];
  const d = district(pos);
  if (!d) return;
  const key = cellAt(metres(pos));
  if (Object.hasOwn(city.tiles, key)) {
    total.skippedCity++;
    return;
  }
  const m = find(pos);
  let tile = tiles.get(key);
  if (!tile) {
    tile = { key, b: [], t: [], l: [], names: new Map(), districts: new Map() };
    tiles.set(key, tile);
  }
  if (signed(r) > 0) r.reverse();
  const rings = [r];
  for (const h of holes) {
    if (!inside(h[0], r)) continue;
    const hole = clean(h);
    if (hole.length < 3 || Math.abs(signed(hole)) < 20) continue;
    if (signed(hole) < 0) hole.reverse();
    rings.push(hole);
  }
  const perimeter = r.reduce(
    (acc, p, i) =>
      acc +
      Math.hypot(
        p[0] - r[(i + 1) % r.length][0],
        p[1] - r[(i + 1) % r.length][1],
      ) /
        10,
    0,
  );
  const width = limit((2 * area) / perimeter, 1, 16),
    type = t.building;
  const tall = ["church", "chapel", "cathedral", "tower"].includes(type);
  const shed =
    ["garage", "garages", "shed", "hut", "carport", "greenhouse"].includes(
      type,
    ) || area < 29;
  const hall =
    [
      "industrial",
      "warehouse",
      "retail",
      "supermarket",
      "commercial",
      "hangar",
    ].includes(type) || area > 1100;
  const flats = ["apartments", "dormitory", "hotel", "school"].includes(type);
  const h = amount(t.height),
    levels = amount(t["building:levels"]),
    roof = t["roof:shape"];
  const measured = h >= 1.5 && h <= 140,
    floors = levels > 0 && levels <= 40;
  const roofTag = amount(t["roof:height"]);
  let form =
    roof === "flat" ||
    (!roof && !tall && (hall || shed || flats || width < 1.6 || area > 590))
      ? 0
      : 1;
  const convex =
    r.length === 4 &&
    r.every(([x, y], i) => {
      const [u, v] = r[(i + 1) % 4],
        [z, w] = r[(i + 2) % 4];
      return (u - x) * (w - v) - (v - y) * (z - u) < 0;
    });
  if (
    form &&
    convex &&
    rings.length === 1 &&
    (roof === "hipped" || roof === "pyramidal" || (!roof && id % 4 === 0))
  )
    form = 2;
  let rise = form
    ? roofTag > 0 && roofTag < 30
      ? roofTag
      : limit(width * 0.54, 1.3, tall ? 9 : 4.7)
    : 0;
  if (measured) rise = Math.min(rise, Math.max(0, h - 2.5));
  const eave = measured
    ? h - rise
    : floors
      ? levels * 3.1 + 0.35
      : shed
        ? 2.7
        : tall
          ? type === "chapel"
            ? 5
            : 10
          : hall
            ? 7.4
            : flats
              ? 12.5
              : area > 190
                ? 6.6
                : area > 100 && id % 3 === 0
                  ? 6.2
                  : 3.85;
  if (measured) total.height++;
  else if (floors) total.levels++;
  else total.estimated++;
  if (roof) total.taggedRoofs++;
  if (!rise) form = 0;
  tile.b.push([
    id,
    Math.round(eave * 10),
    Math.round(rise * 10),
    form,
    rings.map((a) => a.flat()),
  ]);
  count(m, pos, key);
  if (m) tile.names.set(m.name, (tile.names.get(m.name) || 0) + 1);
  tile.districts.set(d.name, (tile.districts.get(d.name) || 0) + 1);
  numbers[d.name].buildings++;
  numbers[d.name].tiles.add(key);
}
for (const r of multis) {
  const ext = stitch(r.outer),
    inner = stitch(r.inner);
  if (ext.incomplete || inner.incomplete) {
    total.invalid++;
    continue;
  }
  for (const ref of r.outer) covered.add(ref);
  let i = 0;
  for (const ring of ext.rings)
    encode(4000000000000 + r.id * 1000 + i++, ring, inner.rings, r.t);
}
for (const w of ways.values()) {
  if (!w.building || covered.has(w.id)) continue;
  if (w.refs.length < 4 || w.refs[0] !== w.refs.at(-1)) {
    total.invalid++;
    continue;
  }
  const ring = w.refs.slice(0, -1).map((id) => nodes.get(id));
  if (ring.every(Boolean)) encode(w.id, ring, [], w.t);
  else total.invalid++;
}
for (const p of points) {
  if (!p.tree && !p.light) continue;
  const tile = tiles.get(cellAt(metres(p.pos)));
  if (!tile || !district(p.pos)) continue;
  if (p.light) {
    tile.l.push(...p.pos);
    total.lights++;
  }
  if (p.tree) {
    tile.t.push(...p.pos);
    total.trees++;
  }
}
for (const [k, record] of Object.entries(city.tiles)) {
  const [l, t] = tileBounds(k);
  const p = [(l + 200) * 10, (t + 200) * 10];
  const m = find(p);
  if (m) count(m, p, k, record.buildings);
}
const groups = new Map(),
  meta = {},
  files = {};
const dominant = (map) => [...map].sort((a, b) => b[1] - a[1])[0]?.[0];
mkdirSync(out, { recursive: true });
for (const [k, t] of [...tiles].sort()) {
  const [x, y] = k.split("_").map(Number);
  const pack = [x, y].map((n) => Math.floor(n / 6)).join("_");
  if (!groups.has(pack)) groups.set(pack, { v: 3, pack, cells: {} });
  groups.get(pack).cells[k] = [t.b, t.t, t.l];
  meta[k] = [
    t.b.length,
    dominant(t.names) || dominant(t.districts),
    dominant(t.districts),
  ];
}
for (const [pack, group] of [...groups].sort()) {
  const bytes = gzipSync(JSON.stringify(group), { level: 9 });
  writeFileSync(join(out, pack + ".bin"), bytes);
  files[pack] = {
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
}
const places = [...catalog.values()]
  .map(({ best, keys, ...m }) => ({ ...m, cells: keys.size }))
  .sort((a, b) => a.name.localeCompare(b.name, "cs"));
const borders = districts.map(({ name, rings }) => [
  name,
  rings.map((r) =>
    r
      .filter((_, i) => !(i % Math.max(1, Math.floor(r.length / 600))))
      .map(metres),
  ),
]);
const districtsInfo = Object.fromEntries(
  targets.map((name) => [
    name,
    {
      buildings: numbers[name].buildings,
      cells: numbers[name].tiles.size,
      municipalities: places.filter((p) => p.district === name).length,
    },
  ]),
);
const summary = {
  version: 3,
  slug,
  origin: city.origin,
  cell: 400,
  bundle: 6,
  source: "© OpenStreetMap contributors · Geofabrik · ODbL 1.0",
  licence: "https://www.openstreetmap.org/copyright",
  sources,
  neighbour,
  date: stats.sourceDate,
  districts: districtsInfo,
  objects: total,
  tiles: meta,
  files,
  places,
  borders,
};
console.log(
  districtsInfo,
  total,
  "missing",
  places.filter((m) => !m.key).map((m) => m.name),
);
const sizes = Object.values(files).map((r) => r.bytes);
console.log({
  bundles: groups.size,
  tiles: tiles.size,
  objects: total.height + total.levels + total.estimated,
  largest: Math.max(...sizes),
  bytes: sizes.reduce((a, b) => a + b, 0),
});

// Optional study-only road centre lines. MapLibre supplies its own street
// network in the game. Store no street names, addresses or user metadata.
if (roadsOutput) {
  const streets = {};
  for (const w of ways.values()) {
    if (!w.t.highway || w.t.tunnel === "yes" || w.t.area === "yes") continue;
    const type = w.t.highway;
    const width = ["motorway", "primary", "trunk", "secondary"].includes(type)
      ? 86
      : ["tertiary", "unclassified"].includes(type)
        ? 66
        : ["cycleway", "service"].includes(type)
          ? 32
          : 51;
    for (let i = 1; i < w.refs.length; i++) {
      const a = nodes.get(w.refs[i - 1]),
        b = nodes.get(w.refs[i]);
      if (!a || !b) continue;
      const [x, z] = a,
        dx = b[0] - x,
        dz = b[1] - z;
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 700));
      const visited = new Set();
      for (let j = 0; j <= n; j++) {
        const k = cellAt([(x + (dx * j) / n) / 10, (z + (dz * j) / n) / 10]);
        if (!tiles.has(k) || visited.has(k)) continue;
        visited.add(k);
        (streets[k] ??= []).push(x, z, b[0], b[1], width);
      }
    }
  }
  writeFileSync(roadsOutput, JSON.stringify(streets));
}

writeFileSync(join(out, "manifest.json"), JSON.stringify(summary) + "\n");
