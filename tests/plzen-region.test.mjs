import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mapData, needsMapData } from "./map-data.mjs";
import { MercatorCoordinate } from "maplibre-gl";
import {
  CENTER,
  cellAt,
  geographic,
  local,
  tileBounds,
  tileKeys,
  inside,
} from "../src/map-lab/footprints.ts";
import {
  decodePacket,
  packetFor,
  packetReader,
  unpackCell,
} from "../src/map-lab/packets.ts";
import { shell } from "../src/map-lab/shell.ts";
import { cityGeometry } from "../src/map-lab/model.ts";
const path = (name) => new URL("../src/map-lab/" + name, import.meta.url);
const region = JSON.parse(readFileSync(path("region/manifest.json")));
const city = JSON.parse(readFileSync(path("city/manifest.json")));
const bytes = (key) =>
  readFileSync(mapData("ql-cz/" + region.revision + "/" + key + ".bin"));
import { nearCzechia } from "../src/map-lab/gate.ts";
import { buildScene, unpack } from "../src/map-lab/assemble.ts";
import {
  districtsByExtract,
  regionForDistrict,
} from "../scripts/czech-districts.mjs";
const index = JSON.parse(readFileSync(path("region/cells.json")));
// CZSO, Statistical Yearbook of the Czech Republic 2026, Table 2.3.
// Includes the capital and the four military training areas.
const expectedUnits = {
  Praha: 1,
  Benešov: 114,
  Beroun: 85,
  Kladno: 100,
  Kolín: 90,
  "Kutná Hora": 88,
  Mělník: 69,
  "Mladá Boleslav": 120,
  Nymburk: 86,
  "Praha-východ": 110,
  "Praha-západ": 79,
  Příbram: 120,
  Rakovník: 83,
  "České Budějovice": 109,
  "Český Krumlov": 47,
  "Jindřichův Hradec": 106,
  Písek: 75,
  Prachatice: 65,
  Strakonice: 112,
  Tábor: 110,
  Domažlice: 76,
  Klatovy: 94,
  "Plzeň-město": 15,
  "Plzeň-jih": 99,
  "Plzeň-sever": 98,
  Rokycany: 68,
  Tachov: 51,
  Cheb: 40,
  "Karlovy Vary": 56,
  Sokolov: 38,
  Děčín: 52,
  Chomutov: 44,
  Litoměřice: 105,
  Louny: 70,
  Most: 26,
  Teplice: 34,
  "Ústí nad Labem": 23,
  "Česká Lípa": 57,
  "Jablonec nad Nisou": 35,
  Liberec: 59,
  Semily: 64,
  "Hradec Králové": 104,
  Jičín: 111,
  Náchod: 78,
  "Rychnov nad Kněžnou": 80,
  Trutnov: 75,
  Chrudim: 108,
  Pardubice: 112,
  Svitavy: 116,
  "Ústí nad Orlicí": 115,
  "Havlíčkův Brod": 120,
  Jihlava: 123,
  Pelhřimov: 120,
  Třebíč: 167,
  "Žďár nad Sázavou": 174,
  Blansko: 116,
  "Brno-město": 1,
  "Brno-venkov": 187,
  Břeclav: 63,
  Hodonín: 82,
  Vyškov: 80,
  Znojmo: 144,
  Jeseník: 24,
  Olomouc: 98,
  Prostějov: 97,
  Přerov: 105,
  Šumperk: 78,
  Kroměříž: 79,
  "Uherské Hradiště": 78,
  Vsetín: 59,
  Zlín: 91,
  Bruntál: 67,
  "Frýdek-Místek": 72,
  Karviná: 17,
  "Nový Jičín": 54,
  Opava: 77,
  "Ostrava-město": 13,
};

const asset = (k) =>
  city.tiles[k]
    ? ["m" + k, city.tiles[k].bytes]
    : ["r" + packetFor(k), region.files[packetFor(k)].bytes];
test("projected models match MapLibre throughout all regions", () => {
  const ref = MercatorCoordinate.fromLngLat(CENTER),
    unit = ref.meterInMercatorCoordinateUnits();
  let worst = 0;
  for (const k of [...Object.keys(region.tiles), ...Object.keys(city.tiles)]) {
    const [x, y] = tileBounds(k),
      center = [x + 200, y + 200],
      ll = geographic(center);
    assert(nearCzechia(ll, 17));
    assert(inside(ll, 17));
    assert(!inside(ll, 15));
    assert.equal(cellAt(local(ll)), k);
    const p = MercatorCoordinate.fromLngLat(ll);
    worst = Math.max(
      worst,
      Math.hypot(
        (p.x - ref.x) / unit - center[0],
        (p.y - ref.y) / unit - center[1],
      ),
    );
  }
  assert(worst < 0.001, "Projection mismatch in metres " + worst);
});
test("district extraction has one reachable 3D view per municipality", () => {
  const all = new Set();
  assert.equal(Object.keys(region.regions).length, 14);
  assert.equal(region.sources.length, Object.keys(districtsByExtract).length);
  assert.equal(new Set(region.sources.map((s) => s.date.slice(0, 10))).size, 1);
  assert.deepEqual(
    Object.keys(region.districts).sort(),
    Object.keys(expectedUnits).sort(),
  );
  for (const [district, expected] of Object.entries(expectedUnits)) {
    const places = region.places.filter((p) => p.district === district);
    assert.equal(places.length, expected, district);
    for (const p of places) {
      assert(p.n > 0 && p.cells > 0 && p.key && p.pos, p.name);
      assert(!all.has(p.id));
      assert.equal(p.region, regionForDistrict[district]);
      all.add(p.id);
      assert(tileKeys(p.pos.map((v) => v / 10)).includes(p.key), p.name);
    }
  }
  assert.equal(all.size, 6258);
});
test("every OSM footprint has valid triangles, lighting and facade indices", needsMapData, async () => {
  const seen = new Set(),
    ids = new Set();
  let buildings = 0,
    triangles = 0,
    maxBuildings = 0;
  for (const [key, meta] of Object.entries(region.files)) {
    const data = bytes(key);
    assert.equal(createHash("sha256").update(data).digest("hex"), meta.sha256);
    const p = await decodePacket(key, data);
    for (const k of Object.keys(p.cells)) {
      assert(!city.tiles[k] && !seen.has(k));
      seen.add(k);
      const d = unpackCell(p, k);
      assert.equal(d.outlines.length, region.tiles[k][0]);
      maxBuildings = Math.max(maxBuildings, d.outlines.length);
      for (const o of d.outlines) {
        const [id, x, z, v, f, w] = shell(o);
        assert(!ids.has(id));
        ids.add(id);
        assert.equal(cellAt([x / 10, z / 10]), k);
        assert(
          v.length >= 12 && v.length % 3 === 0 && v.every(Number.isFinite),
        );
        assert(
          f.length > 0 &&
            f.length % 4 === 0 &&
            f.some((n, i) => i % 4 === 3 && n > 0),
          k + " " + id,
        );
        assert(
          f.every((n, i) =>
            i % 4 === 3 ? Number.isFinite(n) : n >= 0 && n < v.length / 3,
          ),
        );
        assert(
          w.length % 3 === 0 &&
            w.every((n, i) => i % 3 === 2 || (n >= 0 && n < v.length / 3)),
        );
        triangles += f.length / 4;
        buildings++;
      }
    }
  }
  assert.equal(seen.size, Object.keys(region.tiles).length);
  assert.equal(seen.size, index.count);
  assert.equal(
    buildings,
    region.objects.height + region.objects.levels + region.objects.estimated,
  );
  console.log({ buildings, triangles, maxBuildings });
});
test("sixteen-cell cap and coalesced transfer budget include all mixed edges", () => {
  let largest = 0,
    maxRural = 0,
    shared = 0,
    mixed = 0;
  for (const k of [...Object.keys(region.tiles), ...Object.keys(city.tiles)]) {
    const [l, t, r, b] = tileBounds(k);
    for (const x of [l + 1, (l + r) / 2, r - 1])
      for (const z of [t + 1, (t + b) / 2, b - 1]) {
        const keys = tileKeys([x, z]);
        assert(keys.length <= 16 && keys.includes(k));
        const urls = new Map(keys.map(asset));
        const sum = [...urls.values()].reduce((a, b) => a + b, 0);
        if (keys.some((v) => region.tiles[v])) {
          maxRural = Math.max(maxRural, sum);
          if (keys.some((v) => city.tiles[v])) mixed++;
        }
        if (keys.length > urls.size) shared++;
        largest = Math.max(largest, sum);
      }
  }
  assert(shared > 0 && mixed > 0 && largest < 2000000);
  console.log({ largest, maxRural, shared, mixed });
});
test("adjacent requests share one transfer, reject corrupt and aborted packets", needsMapData, async () => {
  const byPack = new Map();
  for (const k of Object.keys(region.tiles)) {
    const packet = packetFor(k);
    byPack.set(packet, (byPack.get(packet) ?? 0) + 1);
  }
  const pack = [...byPack].find(([, n]) => n > 2)[0];
  const keys = Object.keys(region.tiles)
    .filter((t) => packetFor(t) === pack)
    .slice(0, 3);
  let calls = 0;
  const read = packetReader(async (k) => {
    calls++;
    return bytes(k);
  });
  const a = new AbortController();
  await Promise.all(keys.map((k) => read(k, a.signal)));
  await read(keys[0], new AbortController().signal);
  assert.equal(calls, 1);
  a.abort();
  await assert.rejects(read(keys[0], a.signal));
  await assert.rejects(decodePacket("invalid", bytes(pack)));
  await assert.rejects(decodePacket(pack, bytes(pack).subarray(0, 120)));
});
test("representative towns have stable geometry in both styles at close range", needsMapData, async () => {
  for (const name of [
    "Praha",
    "Brno",
    "Ostrava",
    "Havířov",
    "Třinec",
    "Zlín",
    "Olomouc",
    "Pardubice",
    "Hradec Králové",
    "České Budějovice",
    "Jihlava",
    "Liberec",
    "Ústí nad Labem",
    "Břeclav",
    "Manětín",
    "Kralovice",
    "Přeštice",
    "Blovice",
    "Nepomuk",
    "Starý Plzenec",
    "Aš",
    "Cheb",
    "Karlovy Vary",
    "Tachov",
    "Klatovy",
    "Rokycany",
    "Sokolov",
    "Domažlice",
  ]) {
    const place = region.places
      .filter((p) => p.name === name)
      .sort((a, b) => b.n - a.n)[0];
    assert(place?.key && region.tiles[place.key], name);
    const pack = packetFor(place.key),
      d = unpackCell(await decodePacket(pack, bytes(pack)), place.key);
    for (const look of ["town", "arcade"]) {
      const g = cityGeometry(
        [d],
        look,
        "day",
        true,
        place.pos.map((v) => v / 10),
      );
      assert(g.attributes.position.count > 0);
      for (const v of Object.values(g.attributes))
        assert(v.array.every(Number.isFinite));
      g.dispose();
    }
  }
});

test("bitmap has no empty stand-ins, shifted rows or false neighbours", () => {
  assert.equal(index.revision, region.revision);
  let hits = 0;
  for (let i = -1; i <= index.h; i++)
    for (let j = -1; j <= index.w; j++) {
      const k = index.x + j + "_" + (index.y + i);
      const [x, y] = tileBounds(k);
      const hit = inside(geographic([x + 200, y + 200]), 17);
      assert.equal(hit, Boolean(city.tiles[k] || region.tiles[k]), k);
      if (hit) hits++;
    }
  assert.equal(hits, index.count + Object.keys(city.tiles).length);
  assert(!nearCzechia([10, 50], 17));
  assert(!nearCzechia(CENTER, 10));
});
test("remote geometry is local to the camera before conversion to float32", () => {
  const focus = [371700, -12300];
  const ring = [
    3717001, -123000, 3717001, -122914, 3717100, -122914, 3717100, -123000,
  ];
  const blocks = [
    {
      key: cellAt(focus),
      v: 2,
      trees: [],
      lights: [],
      buildings: [],
      outlines: [[914728, 52, 16, 1, [ring]]],
    },
  ];
  const { geometry, grounds, anchor } = buildScene({
    blocks,
    look: "town",
    phase: "day",
    focus,
    detail: true,
    ornaments: true,
    streets: true,
  });
  const data = { anchor, grounds };
  for (const attr of ["position", "uv", "color"])
    data[attr] = geometry.attributes[attr].array;
  const restored = unpack(structuredClone(data));
  assert.deepEqual(restored.anchor, focus);
  assert(data.position.every((n) => Math.abs(n) < 100));
  assert(data.position.some((n) => Math.abs(n - 0.1) < 1e-6));
  restored.geometry.dispose();
  geometry.dispose();
});
