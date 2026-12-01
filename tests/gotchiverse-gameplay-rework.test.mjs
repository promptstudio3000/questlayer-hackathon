import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { createGotchiverse } from "../server/layer/gotchiverse.mjs";
import { fieldSites } from "../server/layer/gotchiverse-world.mjs";
import { portalAction, portalView } from "../server/layer/gotchiverse-portals.mjs";
import { courtPortal, portalsNear } from "../server/layer/realm-portals.mjs";
import { SPAWN } from "../server/layer/gotchiverse-estate.mjs";

function setup(t) {
  const prev = process.env.GOTCHIVERSE_LOCAL;
  process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => {
    if (prev === undefined) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = prev;
  });
  const db = openDatabase(":memory:");
  const now = Date.parse("2026-11-27T12:00:00.000Z");
  t.after(() => db.close());
  createLayerStore(db);
  const game = createGotchiverse(db, () => now);
  db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run("ada", "Ada", now);
  const actor = { id: "ada", name: "Ada" };
  db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?)").run(
    game.status(actor).id,
    actor.id,
    SPAWN.night.x,
    15,
    SPAWN.night.z,
    now,
  );
  const act = (action, payload = {}) =>
    game.action(actor, { scope: game.status(actor).id, requestId: randomUUID(), action, payload });
  return { db, game, actor, now, act };
}

test("Street Spark bridge rewards outdoor GotchiGO play once per day into Portal Bank", (t) => {
  const { db, game, actor, now, act } = setup(t);
  let s = game.state(actor);
  assert.equal(s.bridge.outdoorActions, 0);
  assert.equal(s.bridge.ready, false);
  assert.throws(() => act("bridge-claim-spark"), /GotchiGO outdoors/);

  // Record a real outdoor GotchiGO coin pickup today in main SQLite history.
  db.prepare("INSERT INTO history(id,player_id,kind,title,gold_u,meta,created_at) VALUES(?,?,?,?,?,?,?)").run(
    "h1",
    "ada",
    "coin",
    "Street coin",
    100,
    "{}",
    now,
  );
  s = game.state(actor);
  assert.equal(s.bridge.outdoorActions, 1);
  assert.equal(s.bridge.ready, true);

  s = act("bridge-claim-spark");
  assert.equal(s.bridge.claimed, true);
  assert.equal(s.bridge.ready, false);
  assert.equal(s.alchemica.fud, 25);
  assert.equal(s.pouch.banked.fud, 25);
  assert.equal(s.pouch.banked.kek, 2);
  assert.throws(() => act("bridge-claim-spark"), /already claimed/);
});

test("Citaadel 4-chapter journey tracks real progress and banks chapter Alchemica rewards", (t) => {
  const { db, game, actor, now, act } = setup(t);
  let s = game.state(actor);
  assert.equal(s.journey.total, 4);
  assert.equal(s.journey.done, 0);
  assert.throws(() => act("journey-claim", { id: "shards" }), /Finish this chapter first/);

  // Claim Street Spark to gain >= 10 banked Alchemica (unlocks chapters 1 & 2).
  db.prepare("INSERT INTO history(id,player_id,kind,title,gold_u,meta,created_at) VALUES(?,?,?,?,?,?,?)").run(
    "h2",
    "ada",
    "chest",
    "Zone chest",
    0,
    "{}",
    now,
  );
  s = act("bridge-claim-spark");
  assert.equal(s.journey.steps.find((st) => st.id === "shards").done, true);
  assert.equal(s.journey.steps.find((st) => st.id === "bank").done, true);

  s = act("journey-claim", { id: "shards" });
  assert.equal(s.journey.steps.find((st) => st.id === "shards").claimed, true);
  assert.equal(s.alchemica.fud, 45);
  assert.equal(s.pouch.banked.fud, 45);

  // Ride Court Portal to Day half to unlock chapter 4 ("horizon").
  const h = game.status(actor);
  const cp = courtPortal(h.seed, "night");
  db.prepare(
    "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
  ).run(h.id, actor.id, cp.x, cp.y, cp.z, now);
  s = act("portal-travel", { from: "c:n", to: "twin" });
  assert.equal(s.world.day, true);
  assert.equal(s.journey.steps.find((st) => st.id === "horizon").done, true);
  s = act("journey-claim", { id: "horizon" });
  assert.equal(s.bag["Citaadel Pathfinder"], 1);
});

test("standing on a wild Wayside Portal unlocks it for fast travel from Court Portal", () => {
  const seed = 0x51a7e;
  const h = { id: "gotchiverse", seed, code: null };
  const p = { id: "ada", name: "Ada", balance: 0, alchemica: { fud: 0, fomo: 0, alpha: 0, kek: 0 } };
  const w = { players: { ada: p }, receipts: [], treasury: 0 };
  const wild = portalsNear(seed, SPAWN.night.x, SPAWN.night.z, 900).find((portal) => portal.kind === "wild");
  assert.ok(wild);

  // Standing on the wild portal discovers it.
  const atWild = portalView(w, p, h, wild);
  assert.equal(atWild.discovered, 1);

  // Back at Court Portal, the discovered regional waypoint is now offered and rideable!
  const court = courtPortal(seed, "night");
  const atCourt = portalView(w, p, h, court);
  const way = atCourt.ways.find((entry) => entry.to === "wild:" + wild.id.slice(2));
  assert.ok(way && way.open, "discovered regional portal is listed at Court Portal");

  let landed = null;
  const msg = portalAction(w, p, h, court, "portal-travel", { from: "c:n", to: way.to }, (spot, half) => {
    landed = { ...spot, half };
  });
  assert.match(msg, /carries you across the realm/);
  assert.equal(landed.half, "night");
  assert.equal(landed.x, wild.x);
  assert.equal(landed.z, wild.z);
});

test("Behind the ward chest quest can also be opened after winning a regional trial", (t) => {
  const { db, game, actor, now, act } = setup(t);
  const h = game.status(actor);
  const chest = fieldSites(h.seed, false).find((pt) => pt.id === "chest");
  db.prepare(
    "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
  ).run(h.id, actor.id, chest.x, 15, chest.z, now);
  // Without beating guardian/trial/lick, still blocked.
  assert.throws(() => act("field-step", { id: "chest", target: "chest" }), /Beat the chest guardian first/);
  // Simulate a regional trial win stored in gv_local_state.
  const row = db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get();
  const state = JSON.parse(row.body);
  state.players.ada.trials = { wins: { "tide-spar": 1 } };
  db.prepare("UPDATE gv.gv_local_state SET body=? WHERE id=1").run(JSON.stringify(state));
  const after = act("field-step", { id: "chest", target: "chest" });
  assert.equal(after.quests.maps.find((m) => m.id === "chest").done, true);
});
