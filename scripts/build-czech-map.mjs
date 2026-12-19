// Run from the checkout with Node 24. The destination is a fresh staging
// tree. Partial builds are useful for QA but never pass national validation.
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  readdirSync,
  renameSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { spawnSync } from "node:child_process";
import { districtsByExtract, regionForDistrict } from "./czech-districts.mjs";
import city from "../src/map-lab/city/manifest.json" with { type: "json" };
const digest = (data) => createHash("sha256").update(data).digest("hex");
const read = (f) => JSON.parse(readFileSync(f));
const write = (f, data) => writeFileSync(f, JSON.stringify(data) + "\n");
const slugs = Object.keys(districtsByExtract);
const [mode, source, target, ...opts] = process.argv.slice(2);
if (!["stage", "join"].includes(mode) || !source || !target)
  throw Error(
    "Use stage <extracts> <cache> [--roads] or join <cache> <new directory> [--partial]",
  );
const root = resolve(source),
  out = resolve(target);
const complete = mode === "join" && !opts.includes("--partial");
function stage() {
  const list = readdirSync(root);
  mkdirSync(out, { recursive: true });
  for (const slug of slugs) {
    const files = list.filter((f) =>
      new RegExp("^" + slug + "-(latest|[0-9]{6})\\.osm\\.pbf$").test(f),
    );
    if (!files.length) {
      console.log("Pending", slug);
      continue;
    }
    if (files.length !== 1) throw Error("Ambiguous input " + slug);
    if (
      slug === "ustecky" &&
      !list.some((f) => /^liberecky-(latest|[0-9]{6})[.]osm[.]pbf$/.test(f))
    ) {
      console.log("Pending Liberec boundary for Ústí");
      continue;
    }
    const name = join(root, files[0]),
      dir = join(out, slug),
      meta = join(dir, "manifest.json");
    if (existsSync(meta)) {
      if (read(meta).sources[0].sha256 !== digest(readFileSync(name)))
        throw Error("New snapshot for " + slug + ". Use a fresh cache.");
      if (!opts.includes("--roads") || existsSync(join(dir, "roads.json")))
        continue;
    }
    const cmd = [
      "--max-old-space-size=4800",
      fileURLToPath(new URL("./build-plzen-region.mjs", import.meta.url)),
      slug,
      name,
      dir,
    ];
    if (opts.includes("--roads")) cmd.push(join(dir, "roads.json"));
    const status = spawnSync(process.execPath, cmd, { stdio: "inherit" });
    if (status.status !== 0) throw Error("Extract failed " + slug);
  }
}
function coverage(keys, revision) {
  const coords = keys.map((k) => k.split("_").map(Number));
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const [u, v] of coords) {
    x = Math.min(x, u);
    y = Math.min(y, v);
    r = Math.max(r, u);
    b = Math.max(b, v);
  }
  const w = r - x + 1,
    h = b - y + 1;
  if (!Number.isInteger(w * h) || !(w * h > 0 && w * h < 3000000))
    throw Error("Unexpected coverage extent");
  const bytes = Buffer.alloc(Math.ceil((w * h) / 8));
  for (const [u, v] of coords) {
    const n = (v - y) * w + u - x;
    bytes[n >> 3] |= 1 << (n & 7);
  }
  return {
    revision,
    x,
    y,
    w,
    h,
    count: keys.length,
    bits: bytes.toString("base64"),
  };
}
function combine() {
  const meta = join(out, "src/map-lab/region"),
    pending = join(out, "public/ql-cz/staging");
  if (existsSync(out)) throw Error("Choose a new build directory");
  const districts = {},
    sources = [],
    places = [],
    borders = [],
    objects = {},
    tiles = {},
    files = {},
    regions = {},
    groups = new Map(),
    ids = new Set();
  const uniquePlaces = new Set();
  let shared = 0;
  for (const slug of slugs) {
    const dir = join(root, slug),
      f = join(dir, "manifest.json");
    if (!existsSync(f) && !complete) continue;
    const a = read(f);
    if (
      a.slug !== slug ||
      a.version !== 3 ||
      a.bundle !== 6 ||
      a.cell !== 400 ||
      JSON.stringify(a.origin) !== JSON.stringify(city.origin) ||
      a.sources.length !== 1 ||
      !a.date
    )
      throw Error("Stale cache for " + slug);
    if (sources.length && a.date.slice(0, 10) !== sources[0].date.slice(0, 10))
      throw Error("Inconsistent snapshot " + slug);
    if (slug === "ustecky") {
      const file = join(root, "liberecky", "manifest.json");
      if (
        a.neighbour?.slug !== "liberecky" ||
        !a.neighbour.sha256 ||
        ((complete || existsSync(file)) &&
          read(file).sources[0].sha256 !== a.neighbour.sha256)
      )
        throw Error("Inconsistent Děčín and Litoměřice border source");
    }
    sources.push(...a.sources);
    for (const name of districtsByExtract[slug]) {
      const row = a.districts[name];
      if (!row?.buildings || !row.municipalities || districts[name])
        throw Error("District problem " + name);
      districts[name] = row;
      (regions[regionForDistrict[name]] ??= []).push(name);
    }
    for (const p of a.places) {
      if (uniquePlaces.has(p.id)) throw Error("Duplicate municipality " + p.id);
      uniquePlaces.add(p.id);
      places.push({ ...p, region: regionForDistrict[p.district] });
    }
    borders.push(...a.borders);
    for (const [key, n] of Object.entries(a.objects))
      objects[key] = (objects[key] ?? 0) + n;
    for (const [pack, row] of Object.entries(a.files)) {
      if (!groups.has(pack)) groups.set(pack, []);
      groups.get(pack).push([join(dir, pack + ".bin"), row.sha256]);
    }
    for (const [key, row] of Object.entries(a.tiles)) {
      if (city.tiles[key]) throw Error("Duplicate survey tile " + key);
      const old = tiles[key];
      if (!old) tiles[key] = row;
      else {
        shared++;
        tiles[key] = [
          old[0] + row[0],
          ...(old[0] >= row[0] ? old : row).slice(1),
        ];
      }
    }
  }
  if (!sources.length) throw Error("No extracts staged");
  places.sort((a, b) => a.name.localeCompare(b.name, "cs") || a.id - b.id);
  const empty = places.filter(
    (p) => !p.key || (!tiles[p.key] && !city.tiles[p.key]) || !p.n,
  );
  console.log(
    "Areas",
    Object.keys(regions).length,
    "districts",
    Object.keys(districts).length,
    "municipalities",
    places.length,
    "empty",
    empty.map((p) => p.name),
    "shared",
    shared,
    objects,
  );
  if (
    complete &&
    (places.length !== 6258 ||
      empty.length ||
      Object.keys(districts).length !== 77 ||
      Object.keys(regions).length !== 14)
  )
    throw Error("Check national coverage");
  mkdirSync(meta, { recursive: true });
  mkdirSync(pending, { recursive: true });
  let maxBytes = 0,
    bytes = 0,
    n = 0,
    maxBuildings = 0;
  // Split dense urban packets only. Rural outskirts should keep sharing a
  // request even when two tiny villages are more than three cells apart.
  const dense = [];
  function save(pack, data) {
    writeFileSync(join(pending, pack + ".bin"), data);
    files[pack] = { sha256: digest(data), bytes: data.length };
    maxBytes = Math.max(maxBytes, data.length);
    bytes += data.length;
  }
  for (const [pack, parts] of [...groups].sort()) {
    const merged = { v: 3, pack, cells: {} };
    let data;
    for (const [name, sha] of parts) {
      data = readFileSync(name);
      if (digest(data) !== sha) throw Error("Packet checksum " + name);
      const packet = JSON.parse(gunzipSync(data));
      if (packet.pack !== pack) throw Error(name);
      for (const [k, row] of Object.entries(packet.cells)) {
        if (!merged.cells[k]) merged.cells[k] = row;
        else for (let i = 0; i < 3; i++) merged.cells[k][i].push(...row[i]);
      }
    }
    for (const [k, [houses]] of Object.entries(merged.cells)) {
      if (houses.length !== tiles[k]?.[0]) throw Error("Cell count " + k);
      maxBuildings = Math.max(maxBuildings, houses.length);
      n++;
      for (const [id] of houses) {
        if (ids.has(id))
          throw Error("Overlapping OSM record " + id + " in " + k);
        ids.add(id);
      }
    }
    if (parts.length > 1) data = gzipSync(JSON.stringify(merged), { level: 9 });
    if (data.length <= 130000) {
      save(pack, data);
      continue;
    }
    dense.push(pack);
    const small = new Map();
    for (const [key, row] of Object.entries(merged.cells)) {
      const id =
        "d" +
        key
          .split("_")
          .map((n) => Math.floor(+n / 3))
          .join("_");
      if (!small.has(id)) small.set(id, { v: 3, pack: id, cells: {} });
      small.get(id).cells[key] = row;
    }
    for (const [id, p] of small)
      save(id, gzipSync(JSON.stringify(p), { level: 9 }));
  }
  if (
    n !== Object.keys(tiles).length ||
    ids.size !== objects.height + objects.levels + objects.estimated
  )
    throw Error("Incomplete packet list");
  const revision = digest(JSON.stringify(files)).slice(0, 16);
  const manifest = {
    version: 3,
    revision,
    origin: city.origin,
    cell: 400,
    bundle: 6,
    dense,
    source: "© OpenStreetMap contributors · Geofabrik · ODbL 1.0",
    licence: "https://www.openstreetmap.org/copyright",
    sources,
    date: sources[0].date,
    regions,
    districts,
    objects,
    tiles,
    files,
    places,
    borders,
  };
  renameSync(pending, join(out, "public/ql-cz", revision));
  write(join(meta, "cells.json"), {
    ...coverage(Object.keys(tiles), revision),
    dense,
  });
  write(join(meta, "manifest.json"), manifest);
  console.log({
    revision,
    cells: n,
    buildings: ids.size,
    maxBuildings,
    packets: Object.keys(files).length,
    denseGroups: dense.length,
    maxBytes,
    bytes,
  });
}
if (mode === "stage") stage();
else combine();
