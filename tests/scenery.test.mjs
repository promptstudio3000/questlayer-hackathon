import { buildScene } from "../src/map-lab/assemble.ts";
// Run from the folder containing the source modules with Node 24.
import test from "node:test";
import assert from "node:assert/strict";
import {
  sites,
  sculpt,
  emitMonument,
  declutter,
  nearScenery,
  groupScenery,
  ground,
  sampleGrid,
  setView,
  terrainSession,
  renderFeatures,
} from "../src/map-lab/landmark-kit.mjs";
test("all 25 authored models have finite isolated geometry", () => {
  assert.equal(sites.length, 25);
  assert.equal(new Set(sites.map((s) => s.key)).size, 25);
  for (const s of sites) {
    assert(s.lon > 12 && s.lon < 19 && s.lat > 48 && s.lat < 51.2);
    for (const detail of [true, false]) {
      assert.deepEqual(sculpt(s.key, detail), sculpt(s.key, detail));
      let n = 0;
      emitMonument(
        (a, b, c, k, l) => {
          n++;
          assert([...a, ...b, ...c, k, l].every(Number.isFinite));
        },
        s.key,
        370005,
        -800,
        370,
        0.73,
        1,
        detail,
      );
      assert(n > 20, s.key);
    }
  }
});
test("real tiles win over duplicates, guideposts work without buildings", () => {
  const items = [
    { id: "n1", n: "Test", k: "guide", x: -10, z: 0 },
    { id: "n1", k: "guide", x: -10, z: 0 },
    { id: "n2", k: "rock", x: 120, z: 40 },
    { id: "n3", k: "stone", x: 100000, z: 200 },
  ];
  const near = nearScenery(groupScenery(items), [0, 0], 350);
  assert.equal(near.length, 2);
  const triangles = [];
  assert.equal(
    renderFeatures((...t) => triangles.push(t), near, undefined, [0, 0]).length,
    2,
  );
  assert(triangles.length > 30);
});
test("do not displace a protected game marker or draw over the edge", () => {
  const items = [
    { u: 150, v: 210, w: 90, h: 25, rank: 2 },
    { u: 150, v: 210, w: 125, h: 25, rank: 1 },
    { u: 1200, v: 11, w: 33, h: 20, rank: 0 },
  ];
  const r = declutter(items, 360, 660, [{ x: 100, y: 160, w: 120, h: 52 }]);
  assert(r.length === 1 && r[0].rank === 1);
  assert(r[0].y >= 218);
});
test("terrain sampling and teardown preserve other providers", () => {
  const m = {
    getTerrain() {
      return this.dem;
    },
    setTerrain(v) {
      this.dem = v;
    },
    getProjection: () => ({ type: "mercator" }),
    getSource() {
      return this.src;
    },
    addSource(id, s) {
      this.src = s;
    },
    removeSource() {
      this.src = null;
    },
    getMaxPitch: () => 60,
    jumpTo(o) {
      this.pitch = o.pitch;
    },
    queryTerrainElevation: ([x, z]) => 100 + x / 20,
  };
  const stop = terrainSession(
    m,
    ["https://example.invalid/{z}/{x}/{y}.png"],
    "Data",
  );
  const g = sampleGrid(m, ([x]) => [x, 49.747447], [0, 0]);
  for (let x = -500; x <= 500; x++)
    assert(Math.abs(ground(g, x, 0) - (100 + x / 20)) < 0.001);
  setView(m, "hills", true);
  assert.equal(m.pitch, 58);
  m.setTerrain({ source: "prior" });
  stop();
  assert.equal(m.getTerrain().source, "prior");
});
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { local, tileKeys, mapRevision } from "../src/map-lab/footprints.ts";
import { packetFor, unpackCell } from "../src/map-lab/packets.ts";
import { joinModels, liftBuilding } from "../src/map-lab/scenery.mjs";
import { readViews, chooseView, subscribeViews } from "../src/map-lab/views.ts";
const read = (f) => JSON.parse(gunzipSync(fs.readFileSync(f)));
import { MAP_DATA, mapData, needsMapData } from "./map-data.mjs";
const dir = mapData("ql-sites-08") + "/",
  idx = MAP_DATA ? JSON.parse(fs.readFileSync(dir + "index.json")) : null;
test("all 13 seats and 12 excursions bind at their true map positions", needsMapData, () => {
  for (const site of sites) {
    const focus = local([site.lon, site.lat]),
      [x, z] = focus;
    const tiles = tileKeys(focus).map((k) => {
      const city = "src/map-lab/city/" + k + ".bin";
      if (fs.existsSync(city)) return read(city);
      return unpackCell(
        read(mapData("ql-cz/" + mapRevision) + "/" + packetFor(k) + ".bin"),
        k,
      );
    });
    const groups = new Map();
    for (
      let i = Math.floor((x - 500) / 4000);
      i <= Math.floor((x + 500) / 4000);
      i++
    )
      for (
        let j = Math.floor((z - 500) / 4000);
        j <= Math.floor((z + 500) / 4000);
        j++
      ) {
        let k = i + "_" + j;
        if (idx.tiles[k])
          groups.set(k, read(dir + idx.revision + "/" + k + ".bin"));
      }
    const records = nearScenery(groups, focus, 410);
    assert(
      records.some((p) => p.id === site.id),
      site.key,
    );
    const scene = joinModels(tiles, { records, focus });
    if (site.key === "plzen") {
      assert(
        tiles.some((t) =>
          t.buildings.some((b) => b[0] === "00000000000100681"),
        ),
      );
      assert(!scene.models.some((m) => m.key === "plzen"));
    } else
      assert.equal(
        scene.models.filter((m) => m.key === site.key).length,
        1,
        site.key,
      );
    const outlines = (tiles) =>
      tiles.flatMap((t) => (t.outlines || []).map((o) => o[0]));
    assert.deepEqual(
      outlines(scene.tiles),
      outlines(tiles).filter((id) => !site.omit.includes(id)),
    );
    const absent = joinModels(tiles, { records: [], focus });
    assert.strictEqual(absent.tiles, tiles);
  }
});
test("local elevation and scenery files match their indices", needsMapData, () => {
  const terrain = JSON.parse(fs.readFileSync(dir + "terrain/manifest.json"));
  assert.equal(Object.keys(terrain.files).length, 1399);
  for (const [name, sha] of Object.entries(terrain.files)) {
    const png = fs.readFileSync(dir + "terrain/" + name);
    assert.equal(png.readUInt32BE(16), 256);
    assert.equal(png.readUInt32BE(20), 256);
    assert.equal(createHash("sha256").update(png).digest("hex"), sha);
  }
  const hash = createHash("sha256");
  for (const [name, count] of Object.entries(idx.tiles).sort(([a], [b]) =>
    a.localeCompare(b, "en"),
  )) {
    const bytes = fs.readFileSync(dir + idx.revision + "/" + name + ".bin");
    hash.update(name).update(bytes);
    const rows = JSON.parse(gunzipSync(bytes));
    assert.equal(rows.length, count);
  }
  assert.equal(hash.digest("hex").slice(0, 16), idx.revision);
});
test("hillside roofs stay level and controls share state across menu panels", () => {
  const v = [0, 5, 0, 10, 5, 0, 0, 0, 0];
  liftBuilding(
    v,
    0,
    { left: 0, top: 0, step: 10, side: 2, values: [20, 28, 20, 28] },
    5,
    0,
  );
  assert.equal(v[1], 29);
  assert.equal(v[4], 29);
  assert(v[7] < 20);
  let n = 0;
  const end = subscribeViews(() => n++);
  chooseView("relief");
  assert(readViews().relief);
  chooseView("relief");
  chooseView("hills");
  end();
  chooseView("city");
  assert.equal(n, 3);
});
import { mountScenery } from "../src/map-lab/scenery.mjs";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
test("terrain style is valid, loading margins stay above sea level, teardown is reversible", () => {
  const sources = {},
    layers = [{ id: "roads", source: "roads", type: "line" }];
  const m = {
    getProjection: () => ({ type: "mercator" }),
    getTerrain() {
      return this.dem;
    },
    setTerrain(v) {
      this.dem = v;
    },
    getLayer: (id) => layers.find((l) => l.id === id),
    getSource: (id) => sources[id],
    addSource(id, s) {
      sources[id] = s;
    },
    removeSource(id) {
      delete sources[id];
    },
    getStyle: () => ({ layers }),
    addLayer(l, before) {
      assert.equal(before, "roads");
      layers.unshift(l);
    },
    removeLayer(id) {
      layers.splice(
        layers.findIndex((l) => l.id === id),
        1,
      );
    },
    queryTerrainElevation: ([x]) => (x < 0 ? 0 : 450),
  };
  const stop = terrainSession(
    m,
    ["https://example.invalid/{z}/{x}/{y}.png"],
    "SRTM3",
  );
  assert.equal(m.getTerrain().exaggeration, 1.1);
  assert.equal(layers[0].type, "hillshade");
  const style = { version: 8, sources, layers: [layers[0]] };
  assert.deepEqual(
    validateStyleMin(style).map((x) => x.message),
    [],
  );
  const g = sampleGrid(m, ([x]) => [x, 49.747447], [0, 0]);
  assert.equal(ground(g, -410, 0), 450);
  stop();
  assert.deepEqual(sources, {});
  assert.equal(layers.length, 1);
  assert.equal(m.getTerrain(), null);
});
test("local names hide during rotation, reflow around markers, and do not reload on pitch", needsMapData, async (t) => {
  const oldDoc = globalThis.document,
    oldFetch = globalThis.fetch;
  const evt = {},
    center = sites[0];
  let w = 390,
    h = 844,
    requests = 0;
  const el = (tag) => ({
    tag,
    style: {},
    children: [],
    append(...kids) {
      this.children.push(...kids);
    },
    setAttribute() {},
    replaceChildren() {
      this.children = [];
    },
    remove() {
      this.removed = true;
    },
  });
  globalThis.document = {
    baseURI: "https://preview.invalid/",
    createElement: el,
  };
  globalThis.fetch = async (url) => {
    requests++;
    assert.equal(url.host, "preview.invalid");
    return new Response(fs.readFileSync(mapData(url.pathname.slice(1))));
  };
  const root = {
    ...el("root"),
    get clientWidth() {
      return w;
    },
    get clientHeight() {
      return h;
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: w, height: h }),
    querySelectorAll: () => [
      {
        getBoundingClientRect: () => ({
          x: w / 2 - 35,
          y: h / 2 - 33,
          width: 70,
          height: 66,
        }),
      },
    ],
  };
  const map = {
    getCenter: () => ({ toArray: () => [center.lon, center.lat] }),
    getZoom: () => 16.7,
    getPitch: () => 44,
    getMaxPitch: () => 60,
    getTerrain: () => null,
    getProjection: () => ({ type: "mercator" }),
    project: ([x, y]) => ({
      x: w / 2 + (x - center.lon) * 103000,
      y: h / 2 - (y - center.lat) * 133000,
    }),
    isMoving: () => false,
    on(id, fn) {
      evt[id] = fn;
    },
    off(id) {
      delete evt[id];
    },
    easeTo(o) {
      this.pitch = o.pitch;
    },
    jumpTo(o) {
      this.pitch = o.pitch;
    },
  };
  let scenery;
  t.after(() => {
    scenery?.dispose();
    if (oldDoc) globalThis.document = oldDoc;
    else delete globalThis.document;
    globalThis.fetch = oldFetch;
  });
  scenery = mountScenery(map, root, "/");
  await new Promise((resolve) => scenery.onRefresh(resolve));
  const labels = root.children[0],
    count = requests;
  assert(count >= 2 && count <= 5);
  const before = scenery.revision;
  for ([w, h] of [
    [360, 740],
    [390, 844],
    [780, 360],
    [1440, 920],
  ]) {
    evt.movestart();
    assert.equal(labels.style.visibility, "hidden");
    await evt.moveend();
    evt.idle();
    assert.equal(labels.style.visibility, "visible");
    const names = labels.children.filter((n) => n.tag === "span");
    assert(names.length <= (w < 530 ? 3 : 6));
    if (h > 400) assert(names.some((n) => n.textContent === center.name));
    for (const n of names) {
      const x = parseFloat(n.style.left),
        y = parseFloat(n.style.top),
        width = parseFloat(n.style.width);
      assert(x >= 0 && x + width <= w && y >= 67 && y + 25 < h - 115);
      assert(
        x + width <= w / 2 - 35 ||
          x >= w / 2 + 35 ||
          y + 25 <= h / 2 - 33 ||
          y >= h / 2 + 33,
      );
    }
  }
  chooseView("names");
  assert.equal(labels.hidden, true);
  chooseView("names");
  chooseView("hills");
  assert.equal(map.pitch, 58);
  chooseView("city");
  assert.equal(map.pitch, 44);
  assert.equal(requests, count);
  assert.equal(before, scenery.revision);
  scenery.dispose();
  assert.equal(labels.removed, true);
  assert.equal(Object.keys(evt).length, 0);
});

test("worker mesh includes UVs for every added landmark vertex in both looks", () => {
  const site = sites.find((s) => s.key === "brana");
  const focus = local([site.lon, site.lat]);
  const [x, z] = focus;
  const feature = {
    id: site.id,
    x: x * 10,
    z: z * 10,
    k: "sight",
    n: site.name,
  };
  const records = [
    feature,
    { id: "n1", x: x * 10 + 140, z: z * 10, k: "guide" },
  ];
  for (const look of ["arcade", "town"])
    for (const detail of [true, false]) {
      const batch = buildScene({
        blocks: [],
        look,
        detail,
        phase: "day",
        focus,
        ornaments: true,
        streets: false,
        scenery: { focus, records },
      });
      const { position, uv, color } = batch.geometry.attributes;
      assert(position.count > 300);
      assert.equal(uv.count, position.count);
      assert.equal(color.count, position.count);
      for (const a of [position, color, uv])
        assert(a.array.every(Number.isFinite));
      batch.geometry.dispose();
    }
});
