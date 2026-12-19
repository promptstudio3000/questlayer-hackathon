import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  CENTER,
  local,
  geographic,
  tileKeys,
  inside,
  requested,
  footprintMask,
  tileBounds,
  maskGroups,
} from "../src/map-lab/footprints.ts";
import { arrange } from "../src/map-lab/labels.ts";
import { decodeTile } from "../src/map-lab/survey.ts";
import { cityGeometry } from "../src/map-lab/model.ts";
import { attachMapLab } from "../src/map-lab/layer.ts";

const read = (name) =>
  readFileSync(new URL("../src/map-lab/city/" + name, import.meta.url));
const manifest = JSON.parse(read("manifest.json"));
const tile = (k) => decodeTile(k, read(k + ".bin"));
test("test flag and location guard do not opt normal World or GPS in", () => {
  assert.equal(requested("?mapLab=plzen", false, false), false);
  assert.equal(requested("?mapLab=plzen", true, false), true);
  assert.equal(requested("?mapLab=plzen", false, true), true);
  assert.equal(requested("?city=plzen", true, true), false);
  assert.equal(inside(CENTER, 15), false);
  assert.equal(inside(CENTER, 17), true);
  assert.equal(inside(geographic([1005, 0]), 17), true);
  const [x, y] = local(geographic([-350, 91]));
  assert.ok(Math.hypot(x + 350, y - 91) < 1e-6);
});
test("all compressed municipal tiles round-trip with valid faces and real landmarks", async () => {
  const totals = [0, 0, 0];
  const landmarks = new Map();
  assert.equal(Object.keys(manifest.tiles).length, 625);
  for (const [k, m] of Object.entries(manifest.tiles)) {
    const bytes = read(k + ".bin");
    assert.equal(createHash("sha256").update(bytes).digest("hex"), m.sha256);
    const d = await decodeTile(k, bytes);
    assert.equal(d.buildings.length, m.buildings);
    assert.equal(d.lights.length, m.lights * 2);
    assert.equal(d.trees.length, m.trees * 2);
    totals[0] += m.buildings;
    totals[1] += m.trees;
    totals[2] += m.lights;
    for (const [id, x, z, v, f, w] of d.buildings) {
      assert.ok(
        tileKeys([x / 10, z / 10]).includes(k) ||
          tileBounds(k).every((a, i) =>
            i < 2 ? a <= [x, z][i] / 10 + 0.06 : a >= [x, z][i - 2] / 10 - 0.06,
          ),
      );
      assert.ok(v.length % 3 === 0 && f.length % 4 === 0 && w.length % 3 === 0);
      assert.ok(v.every(Number.isFinite));
      assert.ok(f.every((n, i) => i % 4 === 3 || (n >= 0 && n < v.length / 3)));
      assert.ok(w.every((n, i) => i % 3 === 2 || (n >= 0 && n < v.length / 3)));
      if (["100681", "100682", "101758"].includes(id.slice(-6)))
        landmarks.set(
          id.slice(-6),
          Math.max(...v.filter((a, j) => j % 3 === 2)),
        );
    }
  }
  assert.deepEqual(totals, [63144, 48652, 24481]);
  assert.deepEqual([...landmarks].sort(), [
    ["100681", 1007],
    ["100682", 368],
    ["101758", 407],
  ]);
});
test("wrong revision, wrong tile and truncated files never enter renderer", async () => {
  await assert.rejects(decodeTile("1_2", read("2_2.bin")));
  await assert.rejects(decodeTile("2_2", read("2_2.bin").subarray(0, 256)));
});
test("moving across a seam keeps both districts and stays in the transfer budget", () => {
  assert.deepEqual(tileKeys([0, 0], 155), ["2_2"]);
  assert.ok(tileKeys([0, 0]).length > 4 && tileKeys([0, 0]).includes("2_2"));
  assert.deepEqual(tileKeys([-201, 0]), tileKeys([-199, 0]));
  const bounds = footprintMask(tileKeys([-200, 0])).coordinates[0];
  assert.ok(local(bounds[0])[0] < -585 && local(bounds[2])[0] > 190);
  for (let x = -999; x <= 999; x += 19)
    for (let y = -999; y <= 999; y += 19) {
      const keys = tileKeys([x, y]);
      assert.ok(keys.length >= 1 && keys.length <= 16);
      assert.ok(keys.reduce((n, k) => n + (manifest.tiles[k]?.bytes ?? 0), 0) < 2e6);
    }
});
test("day and night share vertices, light changes, and reduced detail saves triangles", async () => {
  const parts = [await tile("2_2")];
  const day = cityGeometry(parts, "arcade", "day"),
    night = cityGeometry(parts, "arcade", "night"),
    far = cityGeometry(parts, "arcade", "day", false);
  assert.deepEqual(
    day.attributes.position.array,
    night.attributes.position.array,
  );
  assert.notDeepEqual(day.attributes.color.array, night.attributes.color.array);
  assert.ok(day.attributes.position.count > far.attributes.position.count);
  for (const g of [day, night, far]) {
    assert.equal(g.attributes.position.count % 3, 0);
    assert.equal(g.attributes.position.count, g.attributes.color.count);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    g.dispose();
  }
});
test("player stays fixed, active target precedes bystanders, layout is reversible", () => {
  for (const [width, height] of [
    [360, 640],
    [390, 844],
    [844, 390],
    [1280, 720],
    [1440, 900],
  ]) {
    const boxes = [3, 0, 1, 2, 2].map((rank) => ({
      rank,
      x: width / 2,
      y: height / 2,
      w: rank ? 64 : 78,
      h: rank ? 64 : 100,
    }));
    const offsets = arrange(boxes, width, height);
    assert.deepEqual(offsets[1], [0, 0]);
    assert.deepEqual(
      offsets[2],
      arrange([boxes[1], boxes[2]], width, height)[1],
    );
    assert.deepEqual(offsets, arrange(boxes, width, height));
    offsets.forEach(([x, y], i) => {
      assert.ok(
        Math.abs(x) + boxes[i].w / 2 <= width / 2 &&
          Math.abs(y) + boxes[i].h / 2 <= height / 2,
      );
      for (let j = 0; j < i; j++)
        assert.ok(
          Math.abs(offsets[j][0] - x) >= (boxes[i].w + boxes[j].w) / 2 ||
            Math.abs(offsets[j][1] - y) >= (boxes[i].h + boxes[j].h) / 2,
        );
    });
    assert.deepEqual(arrange([boxes[0]], width, height), [[0, 0]]);
  }
});
test("abort, missing tile, world change, re-entry and teardown preserve original map", async () => {
  const old = globalThis.window;
  globalThis.window = { clearTimeout, setTimeout };
  const listeners = new Map(),
    layers = new Map([["zones-fill", {}]]),
    states = [],
    root = { dataset: {} };
  let lnglat = CENTER,
    mode = "mercator",
    callbacks = [],
    repaints = 0;
  const map = {
    getContainer: () => root,
    getProjection: () => ({ type: mode }),
    getZoom: () => 17,
    getCenter: () => ({ toArray: () => lnglat }),
    getLayer: (id) => layers.get(id),
    addLayer: (l, b) => {
      assert.equal(b, "zones-fill");
      layers.set(l.id, l);
    },
    removeLayer: (id) => {
      layers.get(id).onRemove();
      layers.delete(id);
    },
    on: (k, f) => listeners.set(k, f),
    off: (k, f) => {
      assert.equal(listeners.get(k), f);
      listeners.delete(k);
    },
    triggerRepaint: () => repaints++,
  };
  const wait = () => new Promise((resolve) => setImmediate(resolve));
  try {
    const lab = attachMapLab(
      map,
      "day",
      (s) => states.push(s),
      (k, signal) =>
        new Promise((resolve, reject) =>
          callbacks.push({ k, signal, resolve, reject }),
        ),
      undefined,
      undefined,
      // The pilot's single-cell reach keeps one request per rebuild here.
      155,
    );
    lab.select("classic");
    assert.equal(callbacks.length, 0);
    lab.select("arcade");
    assert.equal(states.at(-1), "waiting");
    lab.select("classic");
    assert.ok(callbacks[0].signal.aborted);
    callbacks[0].resolve(await tile("2_2"));
    await wait();
    assert.equal(repaints, 0);
    lab.select("town");
    callbacks[1].reject(new Error("offline"));
    await wait();
    assert.equal(states.at(-1), "failed");
    lab.select("arcade");
    callbacks[2].resolve(await tile("2_2"));
    await wait();
    assert.equal(repaints, 1);
    // Heading-only motion never requests a new block or rebuilds a mesh.
    for (let i = 0; i < 30; i++) {
      listeners.get("move")();
      listeners.get("moveend")();
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(callbacks.length, 3);
    assert.equal(repaints, 1);
    lab.paint("night");
    assert.equal(callbacks.length, 3);
    assert.equal(repaints, 2);
    lab.ornaments(false);
    lab.ornaments(false);
    assert.equal(repaints, 3);
    lab.ornaments(true);
    assert.equal(repaints, 4);
    lab.streets(false);
    lab.streets(false);
    assert.equal(repaints, 5);
    lab.streets(true);
    assert.equal(repaints, 6);
    assert.equal(callbacks.length, 3);
    mode = "globe";
    listeners.get("move")();
    assert.equal(states.at(-1), "outside");
    mode = "mercator";
    lnglat = geographic([-345, 83]);
    lab.select("arcade");
    lab.destroy();
    lab.destroy();
    assert.ok(callbacks.at(-1).signal.aborted);
    for (const c of callbacks.slice(3)) c.reject(Error("cancelled"));
    await wait();
    assert.equal(listeners.size, 0);
    assert.equal(layers.size, 1);
    assert.deepEqual(root.dataset, {});
  } finally {
    if (old === undefined) delete globalThis.window;
    else globalThis.window = old;
  }
});
test("the MapLibre filter suppresses duplicate city polygons and preserves distant ones", async () => {
  const { featureFilter } = await import("@maplibre/maplibre-gl-style-spec");
  const { MercatorCoordinate } = await import("maplibre-gl");
  const expr = [">", ["distance", footprintMask(["2_2"])], 0];
  const filter = featureFilter(expr, "layers[0].filter");
  const m = MercatorCoordinate.fromLngLat(CENTER),
    z = 14,
    x = Math.floor(m.x * 2 ** z),
    y = Math.floor(m.y * 2 ** z);
  function poly(dx) {
    const a = Math.round((m.x * 2 ** z - x) * 8192) + dx,
      b = Math.round((m.y * 2 ** z - y) * 8192);
    const points = [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
      [0, 0],
    ].map(([i, j]) => ({ x: a + i, y: b + j }));
    return { type: 3, properties: {}, geometry: [points] };
  }
  assert.equal(filter.filter({ zoom: z }, poly(0), { z, x, y }), false);
  assert.equal(filter.filter({ zoom: z }, poly(1600), { z, x, y }), true);
});

test("Arcade 03 details are deterministic, textured, reversible and near-only", async () => {
  const block = await tile("2_2");
  const original = JSON.stringify(block);
  const hash = (g, name) =>
    createHash("sha256").update(g.attributes[name].array).digest("hex");
  const view = (look = "arcade", detail = true, extra = true, phase = "day") =>
    cityGeometry([block], look, phase, detail, [0, 0], extra);
  const old = view("arcade", true, false);
  const day = view();
  const stats = day.userData.details;
  for (const name of ["folds", "skylights", "chimneys", "dormers", "panels"])
    assert.ok(stats[name] > 0, name);
  assert.ok(
    day.attributes.position.count < old.attributes.position.count * 1.5,
  );
  assert.equal(day.attributes.uv.count, day.attributes.position.count);
  assert.ok(
    day.attributes.uv.array.every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 1,
    ),
  );
  assert.equal(
    hash(old, "position"),
    hash(view("arcade", true, false), "position"),
  );
  assert.equal(hash(day, "uv"), hash(view(), "uv"));
  assert.notEqual(
    hash(day, "uv"),
    hash(view("arcade", true, true, "night"), "uv"),
  );
  for (const [look, detail] of [
    ["classic", true],
    ["town", true],
    ["arcade", false],
  ]) {
    const a = view(look, detail, false),
      b = view(look, detail, true);
    assert.deepEqual(b.userData.details, old.userData.details);
    for (const attr of ["uv", "position", "color"])
      assert.equal(hash(a, attr), hash(b, attr));
  }
  assert.equal(JSON.stringify(block), original);
});

test("roof creases skip planar diagonals and painted panes stay in the atlas", async () => {
  const { cityTexture, atlasBytes, panelUV, SIZE } =
    await import("../src/map-lab/atlas.ts");
  const tex = cityTexture();
  assert.equal(tex.image.data, atlasBytes());
  assert.equal(tex.image.data.length, SIZE * SIZE * 4);
  assert.equal(tex.generateMipmaps, true);
  for (const name of [
    "house",
    "glass",
    "loft",
    "belfry",
    "gate",
    "rose",
    "ledge",
    "round",
  ]) {
    for (const [warm, night] of [
      [true, false],
      [false, true],
      [false, false],
    ]) {
      const uv = panelUV(name, warm, night);
      assert.ok(uv.flat().every((v) => v > 0.5 && v < 1));
    }
  }
  tex.dispose();
  const roof = (last) =>
    cityGeometry(
      [
        {
          key: "0_0",
          trees: [],
          lights: [],
          buildings: [
            [
              "1",
              0,
              0,
              [0, 0, 80, 100, 0, 140, 100, 100, 140, 0, 100, last],
              [0, 1, 2, 90, 0, 2, 3, 95],
              [],
            ],
          ],
        },
      ],
      "arcade",
      "day",
    );
  assert.equal(roof(80).userData.details.folds, 0);
  assert.equal(roof(175).userData.details.folds, 1);
});
test("04 street art is opt-in to detailed Arcade and never alters survey points", async () => {
  const q = await tile("2_2"),
    syn = await tile("1_2");
  const frozen = JSON.stringify(q);
  const { groundPoint, streetPosition } =
    await import("../src/map-lab/streets.ts");
  const drawn = cityGeometry([q], "arcade", "day");
  const previous = cityGeometry(
    [q],
    "arcade",
    "day",
    true,
    [0, 0],
    true,
    false,
  );
  assert.equal(previous.userData.streets.length, 0);
  assert.equal(drawn.userData.streets.length, 1);
  assert.equal(drawn.userData.streets[0].props.shops, 5);
  assert.ok(
    drawn.attributes.position.count < previous.attributes.position.count * 1.14,
  );
  assert.equal(JSON.stringify(q), frozen);
  const other = cityGeometry([syn], "arcade", "dusk", true, [-338, 87]);
  for (const [g, tileData] of [
    [drawn, q],
    [other, syn],
  ]) {
    const { site, props, lights } = g.userData.streets[0];
    assert.ok(props.benches > 0 && props.trees > 0 && props.beds > 0);
    assert.equal(site.key, tileData.key);
    const coords = new Set();
    for (let i = 0; i < tileData.lights.length; i += 2)
      coords.add(tileData.lights[i] + ":" + tileData.lights[i + 1]);
    for (const [u, v] of lights.slice(0, props.lanterns)) {
      const [x, z] = groundPoint(site, u, v);
      assert.ok(coords.has(Math.round(x * 10) + ":" + Math.round(z * 10)));
      const [X, Z] = streetPosition(site, x, z);
      assert.ok(Math.hypot(X - u, Z - v) < 1e-6);
    }
  }
  for (const [look, detail, extra] of [
    ["arcade", false, true],
    ["arcade", true, false],
    ["classic", true, true],
    ["town", true, true],
  ]) {
    const g = cityGeometry([q], look, "night", detail, [0, 0], extra);
    assert.equal(g.userData.streets.length, 0);
  }
});
test("04 warm lighting and projected shadows are baked into the same local ground plane", async () => {
  const { streetMesh, bakePavement, PPM } =
    await import("../src/map-lab/pavement.ts");
  const q = await tile("2_2");
  const g = cityGeometry([q], "arcade", "night");
  const d = g.userData.streets[0];
  const p = bakePavement(d, g, "night"),
    unlit = bakePavement({ ...d, lights: [] }, g, "night");
  assert.equal(p.colour.length, p.width * p.height * 4);
  const [x, y] = d.lights[0],
    at =
      4 *
      (Math.floor((x - d.site.left) * PPM) +
        p.width * Math.floor((y - d.site.north) * PPM));
  assert.ok(p.colour[at] > unlit.colour[at] + 55);
  assert.ok(p.colour[at + 1] > unlit.colour[at + 1] + 35);
  const plane = streetMesh(p);
  assert.equal(plane.geometry.attributes.position.count, 4);
  assert.equal(plane.geometry.index.count, 6);
  assert.equal(plane.material.map.image.data, p.colour);
  assert.equal(plane.material.map.generateMipmaps, true);
  const blank = cityGeometry([], "arcade", "day");
  const shade = bakePavement(d, g, "day"),
    sun = bakePavement(d, blank, "day");
  let count = 0;
  for (let j = 0; j < shade.colour.length; j += 4)
    if (shade.colour[j] + 15 < sun.colour[j]) count++;
  assert.ok(count > 5000);
  plane.geometry.dispose();
  plane.material.map.dispose();
  plane.material.dispose();
});
test("region coverage is sparse and the map asks for at most sixteen cells", () => {
  const keys = Object.keys(manifest.tiles);
  assert.deepEqual(JSON.parse(read("cells.json")), keys);
  let largest = 0,
    sparse = false;
  for (const key of keys) {
    const [l, t, r, b] = tileBounds(key);
    assert.ok(inside(geographic([(l + r) / 2, (t + b) / 2]), 17));
    for (const x of [l + 1, (l + r) / 2, r - 1])
      for (const z of [t + 1, (t + b) / 2, b - 1]) {
        const group = tileKeys([x, z]);
        assert.ok(
          group.length >= 1 && group.length <= 16 && group.includes(key),
        );
        const bytes = group.reduce(
          (n, k) => n + (manifest.tiles[k]?.bytes ?? 0),
          0,
        );
        largest = Math.max(largest, bytes);
        if (group.length === 3) {
          assert.equal(maskGroups(group).length, 3);
          sparse = true;
        }
      }
  }
  assert.ok(sparse);
  assert.ok(largest < 2e6);
  assert.deepEqual(tileKeys([615000, 415000]), []);
  console.log("Largest regional request (compressed bytes)", largest);
});
test("switches remember the requested look without depending on account or geolocation", async () => {
  const { readLook, chooseLook, subscribeLook } =
    await import("../src/map-lab/preferences.ts");
  const old = globalThis.window;
  const handlers = new Map();
  globalThis.window = {
    addEventListener: (k, fn) => handlers.set(k, fn),
    removeEventListener: (k) => handlers.delete(k),
  };
  try {
    const log = [];
    const unsubscribe = subscribeLook(() => log.push(readLook()));
    chooseLook("town");
    chooseLook("arcade");
    chooseLook("classic");
    unsubscribe();
    assert.deepEqual(log, ["town", "arcade", "classic"]);
    assert.equal(handlers.size, 0);
  } finally {
    if (!old) delete globalThis.window;
    else globalThis.window = old;
  }
});
test("zero-copy assembly produces the same street geometry after transfer", async () => {
  const { buildScene, unpack } = await import("../src/map-lab/assemble.ts");
  const { geometry, grounds, anchor } = buildScene({
    blocks: [await tile("2_2")],
    phase: "day",
    look: "arcade",
    detail: true,
    focus: [0, 0],
    ornaments: true,
    streets: true,
  });
  const payload = { grounds, anchor };
  for (const attr of ["position", "uv", "color"])
    payload[attr] = geometry.attributes[attr].array;
  const expected = payload.position.length;
  const next = unpack(
    structuredClone(payload, {
      transfer: [
        payload.position.buffer,
        payload.uv.buffer,
        payload.color.buffer,
        grounds[0].colour.buffer,
      ],
    }),
  );
  assert.equal(payload.position.byteLength, 0);
  assert.equal(next.geometry.attributes.position.array.length, expected);
  assert.equal(
    next.grounds[0].colour.length,
    next.grounds[0].width * next.grounds[0].height * 4,
  );
});
