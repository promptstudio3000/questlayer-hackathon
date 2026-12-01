import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { createGotchiverse } from "../server/layer/gotchiverse.mjs";
import { column, forEachFeature } from "../server/layer/world.mjs";
import {
  regionalSites,
  southernSites,
} from "../server/layer/regional-sites.mjs";
import {
  fieldSites,
  soundingRoute,
} from "../server/layer/gotchiverse-world.mjs";
import { regionTrialAction } from "../server/layer/region-trials.mjs";

const answers = { lunge: "counter", sweep: "brace", charge: "sidestep" };
function fixture(t) {
  const old = process.env.GOTCHIVERSE_LOCAL;
  process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => {
    if (old === undefined) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = old;
  });
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  let time = Date.now();
  const store = createLayerStore(db, { now: () => time }),
    game = store.gotchiverse;
  function player(id) {
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      id,
      id,
      time,
    );
    return { id, name: id };
  }
  function stand(p, id, dy = 0) {
    const h = game.status(p),
      site = [
        ...regionalSites(h.seed, h.south),
        ...fieldSites(h.seed, h.south),
      ].find((s) => s.id === id);
    db.prepare(
      "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
    ).run(h.id, p.id, site.x, (site.y ?? 15) + dy, site.z, time);
  }
  const act = (
    p,
    action,
    payload = {},
    requestId = randomUUID(),
    scope = game.status(p).id,
  ) => game.action(p, { scope, action, payload, requestId });
  const start = (p, id) => {
    stand(p, id);
    return act(p, "regional-start", { site: id }).trials.fight;
  };
  function win(p, f) {
    while (f.phase === "active")
      f = act(p, "regional-move", { token: f.token, choice: answers[f.intent] })
        .trials.fight;
    assert.equal(f.phase, "won");
    return f;
  }
  const discover = (p) => {
    stand(p, "signal");
    act(p, "survey-signal");
    stand(p, "echo-wreck");
    return act(p, "regional-discover-wreck");
  };
  return {
    db,
    game,
    player,
    act,
    stand,
    start,
    win,
    discover,
    clock: () => time,
    advance: (ms) => (time += ms),
  };
}

test("skiff discovery and trophy belong to the explorer; start-of-bout clasp actually rings once and completes the northern lesson", (t) => {
  const { db, game, player, act, stand, start, win, clock } = fixture(t),
    a = player("Tern"),
    b = player("Finch");
  win(a, start(a, "tide-spar"));
  stand(a, "dock");
  const south = act(a, "depart").world;
  stand(b, "dock");
  act(b, "join", { code: south.code });
  stand(a, "echo-wreck");
  assert.throws(() => act(a, "regional-discover-wreck"), /Record the signal/);
  stand(a, "signal");
  let s = act(a, "survey-signal");
  assert.equal(s.trials.expedition.stage, "wreck");
  assert.equal(s.message, "Signal bearing recorded.");
  assert.throws(() => act(a, "regional-discover-wreck"), /Approach/);
  stand(a, "echo-wreck", 5);
  assert.throws(() => act(a, "regional-discover-wreck"), /Approach/);
  stand(a, "echo-wreck");
  const key = randomUUID();
  s = act(a, "regional-discover-wreck", {}, key);
  assert.deepEqual(s.trials.expedition, {
    stage: "guard",
    recovered: false,
    discovered: true,
    demonstrated: false,
    fieldNotes: {},
  });
  assert.equal(
    act(a, "regional-discover-wreck", {}, key).trials.expedition.stage,
    "guard",
  );
  assert.throws(() => act(a, "regional-discover-wreck"), /already/);
  stand(b, "wake-guard");
  assert.throws(
    () => act(b, "regional-start", { site: "wake-guard" }),
    /Inspect/,
  );
  let f = start(a, "wake-guard");
  while (f.phase === "active")
    f = act(a, "regional-move", {
      token: f.token,
      choice: { brace: "counter", counter: "sidestep", sidestep: "counter" }[
        answers[f.intent]
      ],
    }).trials.fight;
  assert.equal(f.phase, "lost");
  assert.equal(game.state(a).trials.expedition.recovered, false);
  win(a, start(a, "wake-guard"));
  s = game.state(a);
  assert.equal(s.trials.expedition.stage, "return");
  assert.deepEqual(s.trials.equipment.fieldItems.sort(), [
    "Echo Clasp",
    "Tide Buckle",
  ]);
  assert.equal(game.state(b).trials.expedition.recovered, false);
  assert.deepEqual(s.receipts, []);
  assert.equal(s.balance, 0);
  win(a, start(a, "wake-guard"));
  assert.equal(
    game.state(a).trials.equipment.fieldItems.filter((i) => i === "Echo Clasp")
      .length,
    1,
  );
  stand(a, "camp");
  s = act(a, "return");
  assert.equal(s.trials.expedition.stage, "practice");
  f = start(a, "tide-spar");
  act(a, "regional-kit", { item: "Echo Clasp" });
  while (f.intent !== "charge")
    f = act(a, "regional-move", { token: f.token, choice: answers[f.intent] })
      .trials.fight;
  let hp = f.enemyHp;
  f = act(a, "regional-move", { token: f.token, choice: "sidestep" }).trials
    .fight;
  assert.equal(hp - f.enemyHp, 2);
  assert.equal(f.claspActivated, false);
  act(a, "regional-forfeit", { token: f.token });
  f = start(a, "tide-spar");
  while (f.intent !== "charge")
    f = act(a, "regional-move", {
      token: f.token,
      choice: f.round === 1 ? "sidestep" : answers[f.intent],
    }).trials.fight;
  hp = f.enemyHp;
  const action = { token: f.token, choice: "sidestep" },
    receipt = randomUUID();
  s = act(a, "regional-move", action, receipt);
  assert.equal(hp - s.trials.fight.enemyHp, 4);
  assert.equal(s.trials.fight.claspActivated, true);
  assert.match(s.trials.fight.last, /Echo Clasp/);
  assert.equal(s.trials.expedition.stage, "done");
  assert.equal(
    act(a, "regional-move", action, receipt).trials.fight.enemyHp,
    s.trials.fight.enemyHp,
  );
  const saved = createGotchiverse(db, clock).state(a).trials.expedition;
  assert.equal(saved.demonstrated, true);
  assert.equal(Object.values(saved.fieldNotes).length, 1);
  stand(a, "dock");
  s = act(a, "depart");
  assert.equal(s.trials.expedition.stage, "signal");
  stand(a, "signal");
  assert.equal(act(a, "survey-signal").trials.expedition.stage, "wreck");
  stand(a, "echo-wreck");
  assert.equal(
    act(a, "regional-discover-wreck").trials.expedition.stage,
    "guard",
  );
  win(a, start(a, "wake-guard"));
  s = game.state(a);
  assert.equal(s.trials.expedition.stage, "return");
  assert.equal(
    s.trials.equipment.fieldItems.filter((i) => i === "Echo Clasp").length,
    1,
  );
  assert.ok(Object.values(s.trials.expedition.fieldNotes).length >= 1);
});

test("continuing, returning and expiring clears scoped discoveries and bouts, including an idle crew member", (t) => {
  const { game, player, act, stand, start, discover, advance } = fixture(t),
    a = player("Skiff"),
    b = player("Reed");
  stand(a, "dock");
  const leg = act(a, "depart").world;
  stand(b, "dock");
  act(b, "join", { code: leg.code });
  discover(b);
  const f = start(b, "wake-guard");
  stand(b, "camp");
  stand(a, "camp");
  act(a, "continue");
  let s = game.state(b);
  assert.notEqual(s.world.id, leg.id);
  assert.equal(s.trials.fight, null);
  assert.equal(s.trials.expedition.stage, "signal");
  assert.throws(
    () =>
      act(
        b,
        "regional-move",
        { token: f.token, choice: "brace" },
        randomUUID(),
        leg.id,
      ),
    /expedition changed/,
  );
  discover(b);
  start(b, "wake-guard");
  stand(b, "camp");
  act(b, "return");
  assert.equal(game.state(b).trials.fight, null);
  discover(a);
  start(a, "wake-guard");
  advance(49 * 3600_000);
  game.state(b);
  s = game.state(a);
  assert.equal(s.world.south, false);
  assert.equal(s.trials.fight, null);
  assert.equal(s.trials.expedition.discovered, false);
});

test("the four biomes have distinct reachable guardian sites and tells; a second charge does not spend the clasp twice", (t) => {
  const { db, clock } = fixture(t),
    sequences = new Set(),
    names = new Set();
  for (let seed = 0; seed < 4; seed++) {
    const [wreck, guard] = southernSites(seed);
    names.add(guard.name);
    const collision = new Set();
    forEachFeature(seed, 9, 188, 68, 257, (x, y, z) => {
      if (y === 15 || y === 16) collision.add(x + "," + z);
    });
    const road = soundingRoute(seed);
    assert.deepEqual(
      [wreck.x, wreck.z, guard.x, guard.z],
      [road[1].x, road[1].z, road[2].x, road[2].z],
    );
    for (let i = 1; i < road.length; i++) {
      const from = road[i - 1],
        to = road[i],
        n = Math.ceil(Math.hypot(from.x - to.x, from.z - to.z) * 2);
      for (let j = 0; j <= n; j++) {
        const x = Math.floor(from.x + ((to.x - from.x) * j) / n),
          z = Math.floor(from.z + ((to.z - from.z) * j) / n);
        assert.equal(column(seed, x, z).height, 14);
        assert.equal(collision.has(x + "," + z), false);
      }
    }
    const id = "Biome" + seed;
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      id,
      id,
      clock(),
    );
    const p = { id },
      h = { id: "leg-" + seed, seed, south: true },
      invoke = (cmd, payload, pos = guard) =>
        regionTrialAction(
          db,
          p,
          h,
          { ...pos, seen_at: clock() },
          null,
          clock(),
          cmd,
          payload,
          true,
        );
    invoke("regional-discover-wreck", {}, wreck);
    invoke("regional-start", { site: "wake-guard" });
    const seq = [];
    let f = p.regionalTrials.fight;
    while (f.phase === "active") {
      seq.push(f.intent);
      invoke("regional-move", { token: f.token, choice: answers[f.intent] });
    }
    sequences.add(seq.join(","));
    assert.equal(f.phase, "won");
    invoke("regional-kit", { item: "Echo Clasp" });
    if (seed === 2) {
      invoke("regional-start", { site: "wake-guard" });
      f = p.regionalTrials.fight;
      assert.equal(f.intent, "charge");
      invoke("regional-move", { token: f.token, choice: "sidestep" });
      assert.equal(f.enemyHp, 4);
      invoke("regional-move", { token: f.token, choice: "counter" });
      assert.equal(f.enemyHp, 4);
      invoke("regional-move", { token: f.token, choice: "sidestep" });
      assert.equal(f.enemyHp, 2);
    }
  }
  assert.equal(names.size, 4);
  assert.equal(sequences.size, 4);
});
