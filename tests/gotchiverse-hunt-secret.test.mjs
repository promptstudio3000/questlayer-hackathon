// Crystal Hunt keeps its quarry hidden: nothing the browser sees (the round id, the hour, the world seed)
// may be enough to work out the seed of the board. Two explorers who start a hunt at the same moment,
// on the same serial, still dig different quarries.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { createQuarry } from "../server/layer/hunt-game.mjs";

function world(t) {
  const previous = process.env.GOTCHIVERSE_LOCAL; process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => { if (previous === undefined) delete process.env.GOTCHIVERSE_LOCAL; else process.env.GOTCHIVERSE_LOCAL = previous; });
  const db = openDatabase(":memory:"); t.after(() => db.close());
  const clock = { tick: Date.UTC(2026, 10, 22, 6, 0, 0) };
  const g = createLayerStore(db, { now: () => clock.tick }).gotchiverse;
  const read = () => JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
  const join = (name) => {
    const player = { name, id: name.toLowerCase() };
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(player.id, player.name, clock.tick);
    const scope = g.status(player).id;
    const stand = () => db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at")
      .run(scope, player.id, 12, 15, 1, clock.tick);
    return { act: (action, payload = {}) => { stand(); return g.action(player, { action, payload, scope, requestId: randomUUID() }); } };
  };
  return { join, read };
}

test("a hunt's round id does not carry its seed, and two hunts begun alike dig different quarries", (t) => {
  const { join, read } = world(t), ada = join("Ada"), bo = join("Bo");
  const a = ada.act("game-start", { game: "hunt" }).games.round, b = bo.act("game-start", { game: "hunt" }).games.round;
  const seedA = read().players.ada.games.round.seed, seedB = read().players.bo.games.round.seed;
  assert.equal(a.seed, 0);
  assert.ok(!a.id.endsWith("-" + seedA.toString(36)), "the id names the round, not its quarry");
  assert.notEqual(seedA, seedB, "the same hour and serial do not make the same quarry");
  assert.notDeepEqual(createQuarry(seedA).rock, createQuarry(seedB).rock);
  // An open game still hands its seed to the browser, which needs it to draw the board.
  assert.ok(ada.act("game-start", { game: "hop" }).games.round.seed > 0);
});
