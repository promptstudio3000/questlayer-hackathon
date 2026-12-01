import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import {
  SOUTH_CAMP,
  SOUTH_DOCK,
  fieldSites,
} from "../server/layer/gotchiverse-world.mjs";

test("native voxel visits verify a shared southern voyage, coin race, reconnection, team payout and new frontier", (t) => {
  process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => delete process.env.GOTCHIVERSE_LOCAL);
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  let clock = Date.now();
  const store = createLayerStore(db, { now: () => clock }),
    game = store.gotchiverse;
  assert.deepEqual(
    db
      .prepare("SELECT name FROM main.sqlite_master WHERE name LIKE 'gv_%'")
      .all(),
    [],
  );
  const [a, b, c] = ["Tern", "Finch", "Kite"].map((name) => {
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      name,
      name,
      clock,
    );
    return { id: name, name };
  });
  const positions = new Map();
  const enter = (who) => {
    const world = game.status(who);
    const entry = store.expedition.enter(who, world.id);
    positions.set(who.id, entry.spawn);
    return world;
  };
  const step = (
    who,
    action,
    payload = {},
    requestId = randomUUID(),
    scope = game.status(who).id,
  ) => game.action(who, { scope, action, payload, requestId });
  const walk = (who, path) => {
    const id = game.status(who).id;
    let from = positions.get(who.id);
    for (const next of path) {
      for (let i = 0; i < 160; i++) {
        const d = Math.hypot(next.x - from.x, next.z - from.z),
          k = d ? Math.min(1, 3 / d) : 1;
        const pos = {
          x: from.x + k * (next.x - from.x),
          y: 15,
          z: from.z + k * (next.z - from.z),
        };
        clock += 400;
        assert.equal(
          store.expedition.move(who, id, pos).corrected,
          null,
          "blocked path at " + JSON.stringify(pos),
        );
        from = pos;
        if (k === 1) break;
      }
    }
    positions.set(who.id, from);
  };
  [a, b, c].forEach(enter);
  const house = fieldSites(game.status(a).seed, false).find(
    (p) => p.id === "home",
  );
  walk(a, [house]);
  const deed = step(a, "claim-home").home;
  assert.equal(game.ownsLand(a, deed.x0, deed.z0), true);
  assert.equal(game.ownsLand(b, deed.x0, deed.z0), false);
  assert.throws(() => step(a, "claim-home"), /already hold/);
  assert.throws(() => step(a, "depart"), /Walk to South Beach/);
  assert.ok(store.expedition.move(a, "space", SOUTH_DOCK).corrected);
  // A small JPEG fixture exercises site checks, saved evidence, retries and reviewer privacy.
  const image =
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABv/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJoASmD/2Q==";
  const job = "guild-photo";
  assert.throws(
    () => step(b, "submit-field-photo", { job, image }),
    /Move closer/,
  );
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM gv.photos").get().n, 0);
  const keeper = fieldSites(game.status(b).seed, false).find(
    (p) => p.id === "keeper",
  );
  walk(b, [{ x: 12.5, z: 12.5 }, keeper]);
  const photoKey = randomUUID();
  assert.throws(
    () =>
      step(b, "submit-field-photo", { job, image: "data:text/html,invalid" }),
    /small field photo/,
  );
  const capture = step(b, "submit-field-photo", { job, image }, photoKey);
  const photoId = capture.quests.jobs.find((j) => j.id === job).photos[0].id;
  assert.equal(
    step(b, "submit-field-photo", { job, image }, photoKey).quests.jobs.find(
      (j) => j.id === job,
    ).photos.length,
    1,
  );
  assert.equal(game.photo(b, photoId).toString("base64"), image.split(",")[1]);
  assert.equal(game.photo(a, photoId).toString("base64"), image.split(",")[1]);
  assert.throws(() => game.photo(c, photoId), /Photo unavailable/);
  assert.equal(
    game.state(c).quests.jobs.find((j) => j.id === job).photos.length,
    0,
  );
  assert.throws(
    () => step(b, "submit-field-photo", { job, image }),
    /already submitted/i,
  );
  step(a, "do-job", { job, decision: "approve", worker: b.id });
  assert.equal(game.photo(a, photoId).toString("base64"), image.split(",")[1]);
  const route = [{ x: 12.5, z: 7.5 }, SOUTH_DOCK];
  walk(a, route);
  const aTrip = step(a, "depart").world;
  enter(a);
  walk(b, route);
  const bTrip = step(b, "join", { code: aTrip.code }).world;
  enter(b);
  assert.deepEqual(bTrip, aTrip);
  assert.throws(() => game.allow(c, aTrip.id), /different expedition/);
  const signal = fieldSites(aTrip.seed, true).find((p) => p.id === "signal");
  const toSignal = [{ x: SOUTH_CAMP.x, z: signal.z }, signal],
    back = [{ x: SOUTH_CAMP.x, z: signal.z }, SOUTH_CAMP];
  walk(a, toSignal);
  const key = randomUUID();
  const coin = step(a, "coin", {}, key);
  assert.equal(coin.balance, 2);
  assert.equal(step(a, "coin", {}, key).balance, 2);
  assert.throws(() => step(a, "coin"), /Already collected/);
  step(a, "survey-signal");
  walk(b, toSignal);
  assert.throws(() => step(b, "coin"), /Already collected/);
  step(b, "survey-signal");
  walk(a, back);
  assert.throws(() => step(a, "continue"), /Gather the crew/);
  const prize = step(a, "share-treasure");
  assert.equal(prize.balance, 8);
  assert.equal(game.state(b).balance, 6);
  assert.equal(game.status(a).id, aTrip.id);
  walk(b, back);
  const next = step(b, "continue").world;
  assert.notEqual(next.seed, aTrip.seed);
  assert.equal(next.id, game.status(a).id);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM ml_atlas WHERE layer=?").get(aTrip.id)
      .n,
    0,
  );
  enter(a);
  enter(b);
  assert.equal(step(a, "return").world.id, "space");
  assert.equal(step(b, "return").world.id, "space");
  assert.equal(game.state(a).bag["Expedition seal"], 1);
  assert.equal(game.state(a).balance, 8);
  enter(a);
  walk(a, [
    { x: 12.5, z: 5.5 },
    { x: deed.x0 + 7.5, z: deed.z0 + 5.5 },
  ]);
  assert.equal(step(a, "place-signal-lamp").bag["Mounted signal lamp"], 1);
  assert.equal(
    store.expedition
      .snapshot(a, "space", 55, 5)
      .changes.filter(([x, y, z]) => x === deed.x0 + 5 && z === deed.z0 + 5)
      .length,
    3,
  );
  assert.throws(() => step(a, "place-signal-lamp"), /already mounted/);
  const built = store.expedition.edit(a, {
    layer: "space",
    x: deed.x0 + 7,
    y: 15,
    z: deed.z0 + 7,
    expected: 0,
    block: 14,
    requestId: randomUUID(),
  });
  assert.ok(built);
  enter(b);
  const second = step(b, "depart").world;
  assert.notEqual(second.seed, aTrip.seed);
  assert.equal(game.state(b).balance, 6);
});
