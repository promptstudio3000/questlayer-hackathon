import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { regionAt, fieldSites } from "../server/layer/gotchiverse-world.mjs";
import { column, BLOCK, forEachFeature } from "../server/layer/world.mjs";
import { regionalSites } from "../server/layer/regional-sites.mjs";
import { fieldRoute } from "../src/layer/field-route.ts";
import { windcutPath, windcutSites } from "../server/layer/windcut-reach.mjs";

test("Windcut Reach has a real tidal creek and an unobstructed returnable trail through the Tide Gate", () => {
  const seed = 0x51a7e;
  for (const s of windcutSites) {
    assert.equal(regionAt(s.x, s.z)?.id, "south-beach");
    assert.equal(
      column(seed, Math.floor(s.x), Math.floor(s.z), true).height + 1,
      s.y,
    );
    assert.ok(!regionalSites(seed, true).some((site) => site.id === s.id));
  }
  const terrain = (x, z, local = true) =>
    column(seed, Math.floor(x), Math.floor(z), local);
  assert.ok(
    terrain(77, 115).height <= 11,
    "tidal inlet reaches below the water line",
  );
  assert.ok(
    terrain(83, 78).height >= 20,
    "the north cliff stands above the beach",
  );
  assert.notDeepEqual(
    terrain(83, 78),
    terrain(83, 78, false),
    "the unmodified MetaLayer keeps its landscape",
  );
  assert.deepEqual(terrain(150, 92), terrain(150, 92, false));
  const features = new Set();
  forEachFeature(
    seed,
    10,
    64,
    110,
    110,
    (x, y, z, b) => {
      if (b !== BLOCK.air && y >= 15 && y <= 16) features.add(x + "," + z);
    },
    true,
  );
  for (let i = 1; i < windcutPath.length; i++) {
    const a = windcutPath[i - 1],
      b = windcutPath[i],
      n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * 2);
    for (let j = 0; j <= n; j++) {
      const x = a.x + ((b.x - a.x) * j) / n,
        z = a.z + ((b.z - a.z) * j) / n;
      assert.equal(terrain(x, z).height, 14, "unbroken path at " + x + "," + z);
      assert.equal(features.has(Math.floor(x) + "," + Math.floor(z)), false);
    }
  }
  assert.equal(terrain(82, 106).top, BLOCK.plank);
  const [camp, arch] = windcutSites;
  const fromCourt = fieldRoute({ x: 12.5, z: 1.5 }, camp, false);
  assert.ok(fromCourt.some((p) => p.id === "gate"));
  assert.equal(fromCourt.at(-1).id, camp.id);
  assert.equal(fieldRoute(camp, arch, false).at(-1).id, arch.id);
  const home = fieldSites(seed, false).find((s) => s.id === "home");
  const wayHome = fieldRoute(arch, home, false);
  assert.ok(wayHome.some((s) => s.name === "Tide Gate"));
  assert.equal(wayHome.at(-1).id, "home");
});

test("a local shore rubbing and a correctly identified machine leave an individual persistent field note", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const prev = process.env.GOTCHIVERSE_LOCAL;
  process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => {
    if (prev == null) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = prev;
  });
  const now = Date.now(),
    game = createLayerStore(db, { now: () => now }).gotchiverse;
  const a = { id: "Nacre", name: "Nacre" },
    other = { id: "Limpet", name: "Limpet" };
  for (const p of [a, other])
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      p.id,
      p.name,
      now,
    );
  const id = game.status(a).id,
    [camp, arch] = windcutSites;
  const stand = (site, ago = 0, y = site.y) =>
    db
      .prepare(
        "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
      )
      .run(id, a.id, site.x, y, site.z, now - ago);
  const act = (action, payload = {}, requestId = randomUUID()) =>
    game.action(a, { scope: id, action, requestId, payload });
  const sample = () => act("regional-windcut-sample");
  const match = (choice, req) =>
    act("regional-windcut-match", { imprint: choice }, req);
  stand(arch);
  assert.throws(() => match("wheel"), /rubbing/);
  assert.throws(sample, /Approach/);
  stand(camp, 20000);
  assert.throws(sample, /Reconnect/);
  stand(camp, 0, camp.y + 6);
  assert.throws(sample, /Approach/);
  stand(camp);
  assert.ok(sample().trials.landmarks[camp.id]);
  assert.throws(() => match("wheel"), /Approach/);
  stand(arch);
  assert.throws(() => match("coin"), /Choose/);
  const wrong = match("foot");
  assert.match(wrong.message, /footprint/);
  assert.ok(!wrong.trials.landmarks[arch.id]);
  const key = randomUUID(),
    result = match("wheel", key);
  assert.equal(result.trials.landmarks[arch.id], true);
  assert.equal(match("wheel", key).trials.landmarks[arch.id], true);
  assert.throws(() => match("wheel"), /already/);
  assert.equal(game.state(a).balance, 0);
  assert.equal(
    createLayerStore(db, { now: () => now }).gotchiverse.state(a).trials
      .landmarks[arch.id],
    true,
  );
  assert.equal(game.state(other).trials.landmarks[arch.id], undefined);
});
