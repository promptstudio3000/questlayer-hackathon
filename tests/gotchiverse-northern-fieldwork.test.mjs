import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { atlasRegions, regionAt } from "../server/layer/gotchiverse-world.mjs";
import {
  researchStations,
  spanSite,
  researchSites,
  readOrder,
  northStop,
} from "../server/layer/northern-fieldwork.mjs";
import {
  researchGround,
  researchNeighbours,
  researchRoute,
  researchGate,
} from "../server/layer/northern-roads.mjs";
import { regionalSites } from "../server/layer/regional-sites.mjs";
import { column, forEachFeature } from "../server/layer/world.mjs";
const seed = 0x51a7e;
test("every previously empty northern region has its own landscape clue and a grounded station on the permanent road network", () => {
  const supported = new Set([
    ...researchStations.map((s) => s.regionId),
    "the-citaadel",
    "great-portal",
    "south-beach",
    "broken-line",
    "tree-of-fud",
    "poly-lakes",
    "the-aarena",
  ]);
  assert.deepEqual([...supported].sort(), atlasRegions.map((r) => r.id).sort());
  assert.equal(
    new Set(researchStations.map((s) => s.form)).size,
    researchStations.length,
  );
  const south = regionalSites(seed, true);
  const north = regionalSites(seed, false);
  for (const s of researchSites) {
    assert.equal(north.find((v) => v.id === s.id)?.y, s.y);
    assert.ok(!south.some((v) => v.id === s.id));
    assert.equal(
      column(seed, Math.floor(s.x), Math.floor(s.z), true).height + 1,
      s.y,
    );
    const hits = [];
    const x = Math.floor(s.x),
      z = Math.floor(s.z);
    forEachFeature(
      seed,
      x,
      z,
      x + 1,
      z + 1,
      (px, y, pz, b) => {
        if (b && y >= 15 && y <= 16) hits.push([px, y, pz, b]);
      },
      true,
    );
    assert.deepEqual(hits, [], s.id + " has a clear head and feet");
  }
  const pairs = new Set();
  for (const s of researchStations) {
    assert.equal(regionAt(s.x, s.z)?.id, s.regionId);
    const route = researchRoute(researchGate, s);
    assert.equal(route.at(-1).id, s.id);
    let origin = researchGate;
    for (const p of route) {
      const pair = [origin.id, p.id].sort().join("/");
      if (!pairs.has(pair)) {
        pairs.add(pair);
        const n = Math.ceil(Math.hypot(origin.x - p.x, origin.z - p.z) / 2);
        for (let i = 0; i < n; i++) {
          const x = origin.x + ((p.x - origin.x) * i) / n,
            z = origin.z + ((p.z - origin.z) * i) / n;
          assert.equal(
            researchGround(x, z)?.factor,
            0,
            pair + " " + x + " / " + z,
          );
          assert.equal(
            column(seed, Math.floor(x), Math.floor(z), true).height,
            14,
            pair,
          );
        }
      }
      origin = p;
    }
  }
  const a = northStop("north-the-infinity-cliffs"),
    b = northStop("north-impassable-sea");
  assert.ok(researchNeighbours(a.id).some((n) => n.id === b.id));
  assert.deepEqual(researchRoute(b, a).at(-1), a);
});
test("named habitats retain their relief and each repairable span crosses water below the working level", () => {
  const at = (s, dx, dz) =>
    column(seed, Math.floor(s.x + dx), Math.floor(s.z + dz), true);
  for (const s of researchStations.filter((s) => s.task === "span")) {
    const { dx, dz, length } = spanSite(s);
    assert.equal(at(s, dx, dz).height, 10);
    assert.equal(at(s, dx + length / 2 + 1, dz).height, 14);
  }
  const range = (id) => {
    const s = researchStations.find((s) => s.regionId === id),
      heights = [];
    for (let x = -42; x <= 42; x += 6)
      for (let z = -42; z <= 42; z += 6) heights.push(at(s, x, z).height);
    return [Math.min(...heights), Math.max(...heights)];
  };
  assert.ok(range("rofl-reefs")[0] < 11);
  assert.ok(range("laughing-peaks")[1] >= 30);
  assert.ok(range("yield-fields")[1] < 20);
});
test("the five activities require their own clues, a live local pose, and save a personal result for all twenty locations", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const old = process.env.GOTCHIVERSE_LOCAL;
  process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => {
    if (old == null) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = old;
  });
  const now = Date.now(),
    system = () => createLayerStore(db, { now: () => now }).gotchiverse,
    game = system();
  const player = { id: "Reed", name: "Reed" },
    other = { id: "Cairn", name: "Cairn" };
  for (const p of [player, other])
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      p.id,
      p.name,
      now,
    );
  const scope = game.status(player).id,
    save = (site, ago = 0, dy = 0) =>
      db
        .prepare(
          "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
        )
        .run(scope, player.id, site.x, site.y + dy, site.z, now - ago);
  const act = (site, operation, extra = {}, id = randomUUID()) =>
    game.action(player, {
      scope,
      action: "regional-fieldwork",
      requestId: id,
      payload: { site: site.id, operation, ...extra },
    });
  for (const s of researchStations) {
    save(s, 0, 4);
    assert.throws(() => act(s, "place"), /Approach/);
    save(s, 21000);
    assert.throws(() => act(s, "place"), /Reconnect/);
    save(s);
    let completed;
    switch (s.task) {
      case "sample": {
        assert.throws(() => act(s, "place"), /Bring/);
        const wrong = northStop(s.id + "-" + ((s.answer + 1) % 3)),
          right = northStop(s.id + "-" + s.answer);
        save(wrong);
        assert.match(act(wrong, "collect").message, /dull/);
        save(right);
        act(right, "collect");
        assert.equal(
          system().state(player).trials.northStudies[s.id].carrying,
          true,
        );
        save(s);
        completed = act(s, "place");
        break;
      }
      case "sequence": {
        const sorted = [0, 1, 2]
          .sort((a, b) => readOrder(s, a) - readOrder(s, b))
          .map((i) => northStop(s.id + "-" + i));
        save(sorted[1]);
        assert.match(act(sorted[1], "sound").message, /faded/);
        for (const mark of sorted) {
          save(mark);
          completed = act(mark, "sound");
        }
        break;
      }
      case "weight":
        assert.match(act(s, "raise").message, /sags/);
        for (let i = 0; i < s.answer; i++) act(s, "add");
        completed = act(s, "raise");
        break;
      case "channel":
        act(s, "turn");
        if (s.answer === 1) act(s, "turn");
        assert.match(act(s, "release").message, /dry/);
        while (
          game.state(player).trials.northStudies[s.id].setting !== s.answer
        )
          act(s, "turn");
        completed = act(s, "release");
        break;
      case "span": {
        assert.throws(() => act(s, "fit", { size: 8 }), /Choose/);
        assert.match(
          act(s, "fit", { size: (s.answer + 1) % 3 }).message,
          /overhangs|short/,
        );
        const id = randomUUID();
        completed = act(s, "fit", { size: s.answer }, id);
        assert.equal(
          act(s, "fit", { size: s.answer }, id).message,
          completed.message,
        );
        break;
      }
    }
    assert.equal(completed.trials.landmarks[s.id], true);
    assert.equal(completed.message, "Field note saved.");
  }
  const journal = system().state(player).trials;
  assert.ok(researchStations.every((s) => journal.landmarks[s.id]));
  assert.equal(game.state(player).balance, 0);
  assert.deepEqual(game.state(other).trials.landmarks, {});
});

test("live turn guidance carries walkers and runners past workbenches and on to neighbouring sites without alternating turns", () => {
  const startingPoints = researchStations.flatMap((site) => [
    [researchGate, site, 2.5],
    ...researchNeighbours(site.id).map((next) => [site, next, 1.5]),
  ]);
  for (const [origin, target, stride] of startingPoints) {
    const pos = { x: origin.x, z: origin.z };
    const budget = Math.ceil(18000 / stride);
    let reached = false;
    for (let step = 0; step < budget; step++) {
      if (Math.hypot(pos.x - target.x, pos.z - target.z) < 3.7) {
        reached = true;
        break;
      }
      const turn = researchRoute(pos, target)[0];
      const dx = turn.x - pos.x,
        dz = turn.z - pos.z,
        d = Math.hypot(dx, dz);
      assert.ok(d > 0, "stalled on " + turn.id);
      const from = { ...pos },
        advance = Math.min(stride, d);
      pos.x += (dx / d) * advance;
      pos.z += (dz / d) * advance;
      for (const s of researchStations)
        if (Math.abs(pos.x - s.x) < 5 && Math.abs(pos.z - s.z) < 8) {
          for (const t of [0, 0.5, 1]) {
            const x = from.x + (pos.x - from.x) * t,
              z = from.z + (pos.z - from.z) * t;
            assert.ok(
              Math.abs(x - s.x) > 1.88 || z < s.z - 4.4 || z > s.z - 1.7,
              "guide crossed " + s.name + " workbench",
            );
          }
        }
    }
    assert.ok(reached, origin.name + " → " + target.name + " never arrived");
  }
});
