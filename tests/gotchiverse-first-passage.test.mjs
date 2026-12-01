import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { createGotchiverse } from "../server/layer/gotchiverse.mjs";
import { fieldSites } from "../server/layer/gotchiverse-world.mjs";
import { passageObjective, lensStage } from "../src/layer/first-passage.ts";

function setup(t) {
  const previous = process.env.GOTCHIVERSE_LOCAL;
  process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => {
    if (previous === undefined) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = previous;
  });
  const db = openDatabase(":memory:"),
    now = Date.now();
  t.after(() => db.close());
  createLayerStore(db);
  const game = createGotchiverse(db, () => now);
  function player(name) {
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      name,
      name,
      now,
    );
    return { id: name, name };
  }
  function stand(who, id) {
    const h = game.status(who),
      pt = fieldSites(h.seed, h.south).find((pt) => pt.id === id);
    db.prepare(
      "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
    ).run(h.id, who.id, pt.x, 15, pt.z, now);
  }
  function act(
    who,
    action,
    payload = {},
    key = randomUUID(),
    scope = game.status(who).id,
  ) {
    return game.action(who, { scope, requestId: key, action, payload });
  }
  return { db, game, now, player, stand, act };
}

test("first passage connects committed lens stages, private voyage, survey, homecoming and the optional market signature", (t) => {
  const { db, game, player, stand, act, now } = setup(t),
    host = player("Host"),
    guest = player("Guest");
  const north = game.status(host).id;
  let s = game.state(host);
  assert.equal(s.firstPassage, false);
  assert.equal(lensStage(s), 0);
  assert.equal(passageObjective(s).action, "Take the lens");
  stand(host, "market");
  s = act(host, "field-step", { id: "errand", target: "market" });
  assert.equal(lensStage(s), 1);
  assert.equal(passageObjective(s).action, "Fit the lens");
  assert.throws(() => act(host, "depart"), /Walk to South Beach/);
  assert.equal(game.state(host).firstPassage, false);
  stand(host, "dock");
  s = act(host, "field-step", { id: "errand", target: "dock" });
  assert.equal(lensStage(s), 2);
  assert.equal(passageObjective(s).action, "Sail with Skiff");
  const receipt = randomUUID();
  s = act(host, "depart", {}, receipt);
  assert.equal(s.firstPassage, true);
  assert.equal(passageObjective(s).id, "signal");
  const voyage = s.world.id;
  stand(guest, "dock");
  assert.throws(() => act(guest, "join", { code: "000bad" }), /invitation/);
  assert.equal(game.state(guest).firstPassage, false);
  let g = act(guest, "join", { code: s.world.code });
  assert.equal(g.firstPassage, true);
  assert.equal(g.world.id, voyage);
  g = act(guest, "return");
  assert.equal(g.firstPassage, true);
  assert.equal(g.world.south, false);
  assert.equal(passageObjective(g).action, "Take the lens");
  stand(host, "signal");
  s = act(host, "survey-signal");
  assert.equal(passageObjective(s).id, "echo-wreck");
  stand(host, "camp");
  s = act(host, "return");
  assert.equal(s.firstPassage, true);
  assert.equal(s.world.id, north);
  assert.equal(passageObjective(s).action, "Finish delivery");
  assert.equal(act(host, "depart", {}, receipt, north).world.id, north);
  const reloaded = createGotchiverse(db, () => now).state(host);
  assert.equal(reloaded.firstPassage, true);
  assert.equal(lensStage(reloaded), 2);
  assert.equal(passageObjective(reloaded).id, "market");
  stand(host, "market");
  s = act(host, "field-step", { id: "errand", target: "market" });
  assert.equal(s.quests.maps.find((q) => q.id === "errand").done, true);
  assert.equal(passageObjective(s).id, "dock");
});

for (const evidence of [
  "fresh",
  "unrelated inline receipt",
  "SQL receipt",
  "legacy inline receipt",
  "survey seal",
  "active crew",
  "expired crew",
]) {
  test("pre-flag save migration: " + evidence, (t) => {
    const { db, game, player, now } = setup(t),
      who = player("Pip");
    const w = { players: {}, parties: {}, days: {}, receipts: [] };
    const p = (w.players[who.id] = {
      ...who,
      bag: {},
      balance: 0,
      mutations: {},
      trip: null,
    });
    if (evidence === "survey seal") p.bag["Expedition seal"] = 1;
    if (evidence === "SQL receipt")
      db.prepare("INSERT INTO gv.gv_local_mutations VALUES(?,?,?,?)").run(
        who.id,
        randomUUID(),
        "old",
        "Crossed the equator.",
      );
    if (
      evidence === "legacy inline receipt" ||
      evidence === "unrelated inline receipt"
    )
      p.mutations[randomUUID()] = {
        digest: "old",
        message:
          evidence === "legacy inline receipt"
            ? "Crossed the equator."
            : "Stop recorded. Continue the route.",
      };
    if (evidence.endsWith("crew")) {
      p.trip = "0123456789";
      w.parties[p.trip] = {
        code: p.trip,
        leg: 1,
        members: [who.id],
        surveyed: [],
        last: now - (evidence === "expired crew" ? 49 * 3600_000 : 0),
      };
    }
    db.prepare("INSERT INTO gv.gv_local_state VALUES(1,?)").run(
      JSON.stringify(w),
    );
    // Expiration runs globally: even another explorer opening their journal can retire this crew.
    if (evidence === "expired crew") game.state(player("Wren"));
    const state = game.state(who),
      expected = !["fresh", "unrelated inline receipt"].includes(evidence);
    assert.equal(state.firstPassage, expected);
    assert.equal(state.world.south, evidence === "active crew");
    assert.equal(
      createGotchiverse(db, () => now).state(who).firstPassage,
      expected,
    );
  });
}
