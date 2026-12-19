// Process the three official KML archives without extracting or executing content.
// Node 24, system unzip, Three from the existing dependency tree. No API calls.
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { resolve, join } from "node:path";
import { ShapeUtils, Vector2 } from "three";
import { CENTER, local } from "../src/map-lab/footprints.ts";
const input = resolve(process.argv[2] || ".");
const out = resolve(process.argv[3] || "src/map-lab/city");
// Keep the original cell indices, including 2_2 at the cathedral.
// The default compiles the full survey into the public, on-demand data set.
const allSheets = !process.argv.includes("--pilot");
const files = [
  "2024_3D_Plzen_KML.zip",
  "stromy_KML.zip",
  "svetelnamista_KML.zip",
];
function unzip(i, args) {
  return execFileSync(
    "unzip",
    [args[0], join(input, files[i]), ...args.slice(1)],
    { encoding: "utf8", maxBuffer: 160 * 1024 * 1024 },
  );
}
const tiles = new Map(),
  seen = new Set(),
  sheets = [];
function tile(x, z) {
  const key = [x, z].map((v) => Math.floor((v + 1000) / 400)).join("_");
  if (!tiles.has(key))
    tiles.set(key, { v: 2, key, buildings: [], trees: [], lights: [] });
  return tiles.get(key);
}
const inside = (x, z) =>
  allSheets
    ? Number.isFinite(x) &&
      Number.isFinite(z) &&
      Math.max(Math.abs(x), Math.abs(z)) < 20000
    : x >= -1000 && x < 1000 && z >= -1000 && z < 1000;
const dm = (x) => Math.round(x * 10);
function coord(triple) {
  const [a, b, y] = triple.split(",").map(Number);
  return [...local([a, b]), y];
}
function compile(s) {
  const first = s.match(/<coordinates>\s*([\d.,-]+)/);
  if (
    !first ||
    (!allSheets &&
      coord(first[1])
        .slice(0, 2)
        .some((a) => Math.abs(a) > 1280))
  )
    return;
  const data = Object.fromEntries(
    [...s.matchAll(/<SimpleData name="([^"]+)">([^<]*)<\/SimpleData>/g)].map(
      (m) => m.slice(1),
    ),
  );
  const base = Number(data.NMVYS_BUD) - Number(data.RELVYS_BUD);
  if (!Number.isFinite(base) || base < 200 || base > 500) return;
  if (s.includes("<innerBoundaryIs>")) throw Error("Review unhandled 3D holes");
  const polys = [...s.matchAll(/<coordinates>([^<]+)<\/coordinates>/g)].map(
    (m) => m[1].trim().split(/\s+/).map(coord),
  );
  const all = polys.flat(),
    axes = [0, 1].map((i) => all.map((p) => p[i]));
  const [x, z] = axes.map((a) => (Math.min(...a) + Math.max(...a)) / 2);
  if (!inside(x, z)) return;
  const id = data.BUDID_VYH;
  if (!id) throw Error("Missing municipal object ID");
  const hash = createHash("sha256")
    .update(id)
    .update(JSON.stringify(polys))
    .digest("hex");
  if (seen.has(hash)) return;
  seen.add(hash);
  const pts = [],
    index = new Map(),
    faces = [],
    windows = [];
  function idx(p) {
    const key = p.join(",");
    if (!index.has(key)) {
      index.set(key, pts.length / 3);
      pts.push(...p);
    }
    return index.get(key);
  }
  for (const poly of polys) {
    const p = [];
    for (const [a, b, y] of poly) {
      if (![a, b, y].every(Number.isFinite)) throw Error("Invalid ordinate");
      const q = [dm(a), dm(b), dm(Math.max(0, y - base))];
      if (!p.length || p.at(-1).join() !== q.join()) p.push(q);
    }
    if (p.length > 1 && p.at(-1).join() === p[0].join()) p.pop();
    if (p.length < 3 || p.every((q) => q[2] < 3)) continue;
    let u = 0,
      v = 0,
      w = 0;
    for (let i = 0; i < p.length; i++) {
      const [a, b, c] = p[i],
        [d, e, f] = p[(i + 1) % p.length];
      u += (b - e) * (c + f);
      v += (c - f) * (a + d);
      w += (a - d) * (b + e);
    }
    const length = Math.hypot(u, v, w);
    if (length < 9) continue;
    const roof = Math.abs(w) / length > 0.22;
    const omit = [Math.abs(u), Math.abs(v), Math.abs(w)].indexOf(
      Math.max(Math.abs(u), Math.abs(v), Math.abs(w)),
    );
    const shape = p.map(
      (q) => new Vector2(q[(omit + 1) % 3], q[(omit + 2) % 3]),
    );
    const triangles = ShapeUtils.triangulateShape(shape, []);
    const bright = Math.round(
      100 * (0.77 + (0.22 * (u - v)) / length + (0.15 * Math.abs(w)) / length),
    );
    for (const [i, j, k] of triangles)
      faces.push(idx(p[i]), idx(p[j]), idx(p[k]), roof ? bright : -bright);
    // Reserve facade spans on broad vertical faces. Build each window once
    // per side, since some source shells reverse the direction of their rings.
    if (!roof && p.length === 4 && Math.abs(w) / length < 0.01) {
      const ps = [...p].sort((a, b) => a[2] - b[2]);
      const [a, b, c, d] = ps;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (
        len < 36 ||
        len > 650 ||
        Math.abs(a[2] - b[2]) > 15 ||
        c[2] - b[2] < 31
      )
        continue;
      if (
        ![a, b].every((q) =>
          [c, d].some((r) => Math.hypot(q[0] - r[0], q[1] - r[1]) < 2),
        )
      )
        continue;
      windows.push(idx(a), idx(b), c[2]);
    }
  }
  if (faces.length)
    tile(x, z).buildings.push([id, dm(x), dm(z), pts, faces, windows]);
}
for (const sheet of unzip(0, ["-Z1"]).split(/\r?\n/).sort()) {
  if (
    !/^KML\/(?:Plzen|Stribro)_\d+_2024_11_budovy_3D_MultiPatch.kml$/i.test(
      sheet,
    )
  )
    continue;
  if (!allSheets && /Stribro/i.test(sheet)) continue;
  const n = seen.size;
  const kml = unzip(0, ["-p", sheet]);
  for (const m of kml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g))
    compile(m[1]);
  if (seen.size > n) sheets.push(sheet);
}
for (const i of [1, 2]) {
  const xml = unzip(i, ["-p"]);
  const field = i === 1 ? "trees" : "lights";
  for (const m of xml.matchAll(
    /<coordinates>\s*([\d.,-]+)\s*<\/coordinates>/g,
  )) {
    const [x, z] = coord(m[1]);
    if (inside(x, z)) tile(x, z)[field].push(dm(x), dm(z));
  }
}
if (!allSheets && tiles.size !== 25) throw Error("Unexpected survey extent");
mkdirSync(out, { recursive: true });
const summary = {
  version: 2,
  origin: CENTER,
  side: allSheets ? null : 2000,
  offset: 1000,
  tileSize: 400,
  sheets,
  sources: files.map((name, i) => ({
    name,
    source:
      "https://opendata.plzen.eu/public/opendata/detail/" + [238, 163, 130][i],
    sha256: createHash("sha256")
      .update(readFileSync(join(input, name)))
      .digest("hex"),
  })),
  tiles: {},
};
for (const [k, t] of [...tiles].sort()) {
  if (!t.buildings.length && allSheets) continue;
  const data = gzipSync(JSON.stringify(t), { level: 9 });
  summary.tiles[k] = {
    buildings: t.buildings.length,
    triangles: t.buildings.reduce((n, b) => n + b[4].length / 4, 0),
    trees: t.trees.length / 2,
    lights: t.lights.length / 2,
    bytes: data.length,
    sha256: createHash("sha256").update(data).digest("hex"),
  };
  writeFileSync(join(out, k + ".bin"), data);
}
// A small index for exact coverage, loaded only with the map. Do not
// import the full integrity manifest or inline hundreds of tiny tiles.
const keys = Object.keys(summary.tiles);
const cells = keys.map((k) => k.split("_").map(Number));
const cols = cells.map((c) => c[0]),
  rows = cells.map((c) => c[1]);
summary.bounds = [
  Math.min(...cols) * 400 - 1000,
  Math.min(...rows) * 400 - 1000,
  Math.max(...cols) * 400 - 600,
  Math.max(...rows) * 400 - 600,
];
writeFileSync(join(out, "cells.json"), JSON.stringify(keys) + "\n");
writeFileSync(
  join(out, "manifest.json"),
  JSON.stringify(summary, null, 2) + "\n",
);
console.log(
  sheets,
  summary.tiles["2_2"],
  Object.fromEntries(
    ["buildings", "triangles", "trees", "lights", "bytes"].map((f) => [
      f,
      Object.values(summary.tiles).reduce((n, t) => n + t[f], 0),
    ]),
  ),
);
