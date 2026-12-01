import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createGotchiverse } from "../server/layer/gotchiverse.mjs";
import { DEFAULT_LAYER } from "../server/layer/layers.mjs";
import { createLayerStore } from "../server/layer/store.mjs";

test("walk, orient and rehearse a private scene; independent review, public visits, editing and durable completion", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  createLayerStore(db);
  const game = createGotchiverse(db),
    owner = { id: "artist", name: "Copper" },
    guest = { id: "friend", name: "Finch" },
    curator = { id: "keeper", name: "Luma" };
  for (const p of [curator, owner, guest]) {
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      p.id,
      p.name,
      Date.now(),
    );
    game.state(p);
  }
  const place = (p, x, z) =>
    db
      .prepare(
        "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
      )
      .run(DEFAULT_LAYER, p.id, x, 15, z, Date.now());
  const act = (p, action, payload = {}, requestId = randomUUID()) =>
    game.action(p, { scope: DEFAULT_LAYER, action, payload, requestId })
      .workshop;
  for (const p of [owner, guest, curator]) place(p, 12.5, 2.5);
  let mine = act(owner, "scene-new").mine[0],
    id = mine.id;
  const edit = (action, a = {}) => {
    const d = game.state(owner).workshop.mine[0].draft;
    return act(owner, action, { id, version: d.version, ...a });
  };
  edit("scene-text", {
    title: "The lost wheel",
    clue: "Find the wheel beside the tide lamps.",
    model: "lick-speedy",
  });
  const v = game.state(owner).workshop.mine[0].draft.version;
  assert.throws(
    () => act(guest, "scene-place", { id, version: v }),
    /Only the author/,
  );
  assert.throws(
    () => act(owner, "scene-place", { id, version: v - 1 }),
    /draft changed/,
  );
  assert.throws(
    () => edit("scene-place", { slot: "start", turn: 1, x: 75, y: 15, z: 9 }),
    /position changed/,
  );
  edit("scene-place", { slot: "start", turn: 1, x: 12, y: 15, z: 2 });
  assert.throws(
    () => edit("scene-place", { slot: "end", turn: 1, x: 12, y: 15, z: 2 }),
    /seven blocks/,
  );
  place(owner, 12.5, 12.5);
  edit("scene-place", { slot: "end", turn: 2, x: 12, y: 15, z: 12 });
  const draft = game.workshop(owner).scenes[0];
  assert.equal(draft.preview, true);
  assert.equal(game.workshop(guest).scenes.length, 0);
  const visit = (
    p,
    q,
    slot,
    cmd = q.preview ? "scene-preview-visit" : "scene-visit",
  ) => act(p, cmd, { id: q.id, revision: q.revision, slot });
  assert.throws(() => visit(guest, draft, "start"), /private rehearsal/);
  assert.throws(() => visit(owner, draft, "start"), /trail sign/);
  place(owner, 12.5, 2.5);
  visit(owner, draft, "start");
  place(owner, 12.5, 12.5);
  assert.equal(visit(owner, draft, "end").scenes[0].done, true);
  mine = edit("scene-submit").mine[0];
  assert.throws(
    () =>
      act(owner, "scene-review", {
        id,
        version: mine.draft.version,
        decision: "approve",
      }),
    /another northern/i,
  );
  act(curator, "scene-review", {
    id,
    version: mine.draft.version,
    decision: "approve",
  });
  const q = game.workshop(guest).scenes[0];
  assert.equal(q.start.turn, 1);
  assert.equal(q.end.turn, 2);
  assert.throws(() => visit(guest, q, "end"), /trail sign first/);
  visit(guest, q, "start");
  assert.throws(() => visit(guest, q, "end"), /marked relic/);
  place(guest, 12.5, 12.5);
  assert.equal(visit(guest, q, "end").scenes[0].done, true);
  act(owner, "scene-edit", { id, revision: q.revision });
  place(owner, 15.5, 13.5);
  edit("scene-place", { slot: "end", turn: 3, x: 15, y: 15, z: 13 });
  assert.equal(game.workshop(guest).scenes[0].end.x, 12.5);
  const revised = edit("scene-submit").mine[0];
  act(curator, "scene-review", {
    id,
    version: revised.draft.version,
    decision: "approve",
  });
  assert.throws(() => visit(guest, q, "start"), /quest changed/);
  const final = createGotchiverse(db).state(guest);
  assert.equal(final.workshop.scenes[0].end.x, 15.5);
  assert.equal(final.workshop.scenes[0].done, true);
  assert.equal(final.balance, 0);
});
