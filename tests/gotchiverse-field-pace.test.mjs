import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import {
  FIELD_RUN,
  FIELD_BOOST,
  FIELD_WALK,
} from "../server/layer/field-pace.mjs";

test("both native movement checks accept the fivefold local sprint and still correct impossible jumps", (t) => {
  const before = process.env.GOTCHIVERSE_LOCAL;
  t.after(() => {
    if (before === undefined) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = before;
  });
  for (const [enabled, layer, z] of [
    [true, "space", 10],
    [true, "gv-0123456789-1", 214],
    [false, "space", 10],
  ]) {
    process.env.GOTCHIVERSE_LOCAL = enabled ? "1" : "0";
    const db = openDatabase(":memory:");
    t.after(() => db.close());
    let time = Date.now();
    const store = createLayerStore(db, { now: () => time }),
      actor = { id: "Sprinter", name: "Sprinter" };
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      actor.id,
      actor.name,
      time,
    );
    db.prepare(
      "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?)",
    ).run(layer, actor.id, 12.5, 32, z, time);
    const visit = (x, pz = z) =>
      store.visit(actor, { layer, expedition: true, x, y: 32, z: pz });
    assert.equal(visit(12.5).corrected, null);
    time += 1000;
    const result = visit(12.5 + FIELD_RUN * FIELD_BOOST);
    if (enabled) {
      assert.equal(result.corrected, null);
      time += 1000;
      assert.equal(visit(55 + FIELD_WALK * FIELD_BOOST).corrected, null);
      time += 1000;
      assert.equal(visit(199).corrected.x, 78);
      time += 1000;
      assert.equal(visit(78, z > 140 ? 100 : 200).corrected.z, z);
    } else assert.equal(result.corrected.x, 12.5);
  }
});
