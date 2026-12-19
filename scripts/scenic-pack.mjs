// Build the visibility index and immutable scenic point packets from regional extracts.
// node scripts/scenic-pack.mjs /path/to/raw08
import fs from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";

import { groupScenery } from "../src/map-lab/landmark-kit.mjs";
const cache = process.argv[2],
  out = "public/ql-sites-08";
const root = "src/map-lab";
const m = JSON.parse(fs.readFileSync(path.join(root, "region/manifest.json")));
if (m.places.length !== 6258 || m.sources.length !== 13)
  throw Error("Need national revision 07");
// Horizontal strip lookup over the same simplified district borders as
// the national packets. Retain a small seam at the border for summits.
const bands = new Map();
for (const [, rings] of m.borders)
  for (const ring of rings) {
    for (let j = 0; j < ring.length; j++) {
      const [x, z] = ring[j],
        [u, v] = ring[(j + 1) % ring.length];
      for (
        let bucket = Math.floor(Math.min(z, v) / 500);
        bucket <= Math.floor(Math.max(z, v) / 500);
        bucket++
      ) {
        if (!bands.has(bucket)) bands.set(bucket, []);
        bands.get(bucket).push([x, z, u, v, ring]);
      }
    }
  }
function covered(a, b) {
  const hits = new Set();
  for (const [x, z, u, v, ring] of bands.get(Math.floor(b / 500)) || []) {
    if (z > b === v > b) continue;
    const cross = x + ((b - z) * (u - x)) / (v - z);
    if (Math.abs(cross - a) < 150) return true;
    if (cross > a) {
      if (hits.has(ring)) hits.delete(ring);
      else hits.add(ring);
    }
  }
  return hits.size > 0;
}
const rows = [];
for (const s of m.sources) {
  const slug = s.url.split("/").at(-2);
  const f = JSON.parse(
    gunzipSync(fs.readFileSync(path.join(cache, slug + ".features.gz"))),
  );
  if (f.sha !== s.sha256) throw Error("Mismatched map data " + slug);
  for (const p of f.data) {
    if (
      ![
        "cliff",
        "rock",
        "stone",
        "guide",
        "monument",
        "citywalls",
        "church",
        "chapel",
        "cathedral",
      ].includes(p.k) &&
      (!p.n ||
        ![
          "city",
          "town",
          "village",
          "square",
          "suburb",
          "quarter",
          "neighbourhood",
          "locality",
          "saddle",
          "castle",
          "monastery",
          "city_gate",
          "townhall",
          "view",
          "ruins",
          "peak",
          "arch",
          "tower",
          "bare_rock",
        ].includes(p.k)) &&
      ![248040589, 34334173, "n495952450", 443238530, "n251874927"].includes(
        p.id,
      )
    )
      continue;
    if (!covered(p.x / 10, p.z / 10) && p.id !== "n1850303773") continue;
    if (p.k !== "cliff" && p.k !== "citywalls") p.g = p.g ? true : undefined;
    delete p.w;
    delete p.r;
    delete p.p;
    rows.push(p);
  }
}
const chunks = groupScenery(rows);
const compressed = new Map(),
  index = {
    tiles: {},
    revision: "",
    date: m.date,
    source: "© OpenStreetMap contributors · ODbL 1.0",
    url: "https://openstreetmap.org/copyright",
  };
const hash = createHash("sha256");
for (const [id, records] of [...chunks].sort(([a], [b]) =>
  a.localeCompare(b, "en"),
)) {
  const data = gzipSync(JSON.stringify(records), { level: 9 });
  hash.update(id).update(data);
  compressed.set(id, data);
  index.tiles[id] = records.length;
}
index.revision = hash.digest("hex").slice(0, 16);

const dir = path.join(out, index.revision);
fs.mkdirSync(dir, { recursive: true });
index.counts = {};
for (const [id, bytes] of compressed) {
  fs.writeFileSync(path.join(dir, id + ".bin"), bytes);
  for (const { k } of chunks.get(id))
    index.counts[k] = (index.counts[k] || 0) + 1;
}
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify(index));
console.log(dir, compressed.size, index.counts);
