// Geofabrik OSM PBF, parsed with MapLibre's existing pbf dependency.
// Keep only geometry and rendering tags. Ignore edits, names of people,
// addresses and unrelated map features. Node 24, no server or API calls.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { PbfReader } from "pbf";

function fields(bytes, visit) {
  const b = new PbfReader(bytes);
  for (let n; (n = b.nextField());) visit(n, b);
}
function packed(p, delta = false) {
  if (!delta) return p.readPackedVarint();
  const a = p.readPackedSVarint();
  for (let i = 1; i < a.length; i++) a[i] += a[i - 1];
  return a;
}
function tags(keys, vals, dict) {
  const t = Object.create(null);
  for (let i = 0; i < keys.length; i++) t[dict[keys[i]]] = dict[vals[i]];
  return t;
}
export function extract(file, local, partial = false, scenery = undefined) {
  const bytes = readFileSync(file),
    sha256 = createHash("sha256").update(bytes).digest("hex");
  const blocks = [],
    nodes = new Map(),
    ways = new Map(),
    admin = [],
    multis = [],
    points = [],
    members = new Set(),
    centres = new Set();
  const stats = {
    sha256,
    bytes: bytes.length,
    sourceDate: "",
    blocks: 0,
    nodes: 0,
    ways: 0,
    relations: 0,
  };
  for (let i = 0; i < bytes.length;) {
    if (i + 4 > bytes.length) {
      if (partial) break;
      throw Error("Truncated PBF length");
    }
    const length = bytes.readUInt32BE(i);
    i += 4;
    if (i + length > bytes.length) {
      if (partial) break;
      throw Error("Truncated PBF header");
    }
    let kind, size;
    fields(bytes.subarray(i, i + length), (n, p) => {
      if (n === 1) kind = p.readString();
      if (n === 3) size = p.readVarint();
    });
    i += length;
    if (!size || size > 32 * 1024 * 1024) throw Error("Invalid PBF block size");
    if (i + size > bytes.length) {
      if (!partial) throw Error("Incomplete file");
      break;
    }
    const body = bytes.subarray(i, i + size);
    i += size;
    if (kind === "OSMData") blocks.push(body);
    else if (kind === "OSMHeader")
      fields(unwrap(body), (n, p) => {
        if (n === 32)
          stats.sourceDate = new Date(p.readVarint() * 1000).toISOString();
      });
  }
  function unwrap(body) {
    let raw;
    fields(body, (n, p) => {
      if (n === 1) raw = p.readBytes();
      if (n === 3)
        raw = inflateSync(p.readBytes(), { maxOutputLength: 32 * 1024 * 1024 });
    });
    if (!raw) throw Error("Unsupported PBF encoding");
    return raw;
  }
  stats.blocks = blocks.length;
  function visit(parts, wanted) {
    for (const block of parts) {
      const groups = [],
        dict = [];
      let granularity = 100,
        latOffset = 0,
        lonOffset = 0;
      fields(unwrap(block), (n, p) => {
        if (n === 1)
          fields(p.readBytes(), (f, s) => {
            if (f === 1) dict.push(s.readString());
          });
        if (n === 2) groups.push(p.readBytes());
        if (n === 17) granularity = p.readVarint();
        if (n === 19) latOffset = p.readVarint(true);
        if (n === 20) lonOffset = p.readVarint(true);
      });
      const xy = (lat, lon) =>
        local([
          (lon * granularity + lonOffset) * 1e-9,
          (lat * granularity + latOffset) * 1e-9,
        ]).map((v) => Math.round(v * 10));
      for (const g of groups)
        fields(g, (kind, p) => {
          if (!wanted.includes(kind)) return;
          if (kind === 2) {
            let ids,
              lat,
              lon,
              t = [];
            fields(p.readBytes(), (n, q) => {
              if (n === 1) ids = packed(q, true);
              if (n === 8) lat = packed(q, true);
              if (n === 9) lon = packed(q, true);
              if (n === 10) t = packed(q);
            });
            stats.nodes += ids.length;
            for (let i = 0, j = 0; i < ids.length; i++) {
              const id = ids[i];
              const attributes =
                scenery && t[j] ? Object.create(null) : undefined;
              let tree = false,
                light = false,
                place,
                name;
              while (t[j]) {
                const k = dict[t[j++]],
                  v = dict[t[j++]];
                if (attributes) attributes[k] = v;
                if (k === "natural" && v === "tree") tree = true;
                if (k === "highway" && v === "street_lamp") light = true;
                if (k === "place") place = v;
                if (k === "name") name = v;
              }
              j++;
              if (scenery) {
                if (attributes || nodes.has(id)) {
                  const pos = xy(lat[i], lon[i]);
                  if (nodes.has(id)) nodes.set(id, pos);
                  if (attributes) scenery.node(id, pos, attributes);
                }
                continue;
              }
              const named =
                name && ["city", "town", "village", "hamlet"].includes(place);
              if (!tree && !light && !named && !nodes.has(id)) continue;
              const pos = xy(lat[i], lon[i]);
              if (nodes.has(id)) nodes.set(id, pos);
              if (tree || light || named)
                points.push({
                  id,
                  pos,
                  tree,
                  light,
                  name: named ? name : "",
                  place,
                });
            }
            return;
          }
          let id,
            keys = [],
            vals = [],
            refs = [],
            roles = [],
            types = [],
            lat,
            lon;
          fields(p.readBytes(), (f, q) => {
            if (f === 1) id = kind === 1 ? q.readSVarint() : q.readVarint();
            if (f === 2) keys = packed(q);
            if (f === 3) vals = packed(q);
            if (f === 8 && kind === 3) refs = packed(q, true);
            if (f === 8 && kind === 4) roles = packed(q);
            if (f === 9 && kind === 4) refs = packed(q, true);
            if (f === 10 && kind === 4) types = packed(q);
            if (f === 8 && kind === 1) lat = q.readSVarint();
            if (f === 9 && kind === 1) lon = q.readSVarint();
          });
          if (kind === 1) {
            if (nodes.has(id)) nodes.set(id, xy(lat, lon));
            return;
          }
          const t = tags(keys, vals, dict);
          if (scenery) {
            if (kind === 3 && scenery.way(id, t, refs))
              for (const ref of refs) nodes.set(ref, null);
            if (kind === 4)
              scenery.relation(
                id,
                t,
                refs.filter(
                  (_, i) => types[i] === 1 && dict[roles[i]] === "outer",
                ),
              );
            return;
          }
          const building =
            t.building &&
            ![
              "no",
              "demolished",
              "construction",
              "ruins",
              "underground",
              "roof",
            ].includes(t.building) &&
            t.location !== "underground";
          if (kind === 4) {
            stats.relations++;
            const boundary =
              t.boundary === "administrative" &&
              t.name &&
              ([5, 8].includes(+t.admin_level) ||
                /^(hlavní město )?Praha$/i.test(t.name));
            if (!boundary && (!building || t.type !== "multipolygon")) return;
            const r = { id, t, outer: [], inner: [] };
            for (let i = 0; i < refs.length; i++) {
              const role = dict[roles[i]],
                ref = refs[i];
              if (
                types[i] === 1 &&
                (!role || role === "outer" || role === "inner")
              ) {
                members.add(ref);
                r[role || "outer"].push(ref);
              }
              if (types[i] === 0 && role === "admin_centre") {
                r.centre = ref;
                centres.add(ref);
                nodes.set(ref, null);
              }
            }
            if (r.outer.length) (boundary ? admin : multis).push(r);
          }
          if (kind === 3) {
            stats.ways++;
            const road =
              /^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|residential|living_street|pedestrian|unclassified|service|cycleway)$/.test(
                t.highway,
              );
            if (!members.has(id) && !building && !road) return;
            for (const ref of refs) nodes.set(ref, null);
            // Render geometry needs a small allow-list, even in a dense capital.
            const attrs = {};
            for (const k of [
              "building",
              "height",
              "building:levels",
              "roof:shape",
              "roof:height",
              "highway",
              "tunnel",
              "area",
            ])
              if (t[k] !== undefined) attrs[k] = t[k];
            ways.set(id, { id, refs, t: attrs, building });
          }
        });
    }
  }
  // Sorted Geofabrik extracts contain homogeneous blocks. Classify them once.
  const rels = [],
    lines = [],
    dense = [];
  for (const block of blocks) {
    const kinds = new Set();
    fields(unwrap(block), (n, p) => {
      if (n === 2) fields(p.readBytes(), (k) => kinds.add(k));
    });
    if (kinds.has(4)) rels.push(block);
    if (kinds.has(3)) lines.push(block);
    if (kinds.has(1) || kinds.has(2)) dense.push(block);
  }
  visit(rels, [4]);
  visit(lines, [3]);
  visit(dense, [1, 2]);
  console.log(stats, {
    admin: admin.length,
    ways: ways.size,
    needed: nodes.size,
    points: points.length,
    multis: multis.length,
  });
  return { stats, nodes, ways, admin, multis, points };
}
