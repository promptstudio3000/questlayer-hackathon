import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  fieldLore,
  fieldAuras,
  fieldPlaces,
  fieldQuestions,
} from "../server/layer/gotchiverse-quiz.mjs";
import {
  fieldSites,
  frontierBiome,
} from "../server/layer/gotchiverse-world.mjs";
import { fieldPatrol } from "../server/layer/gotchiverse-patrol.mjs";
import {
  questAction,
  questView,
  playerScene,
} from "../server/layer/gotchiverse-quests.mjs";
import { questTemplateCatalog } from "../server/quest-templates.mjs";
const data = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const scene = (seed = 1, south = false) => ({
  id: south ? "trip-test" : "space",
  south,
  seed,
  leg: south ? 1 : 0,
  name: frontierBiome(seed).name,
  fins: south ? frontierBiome(seed).fins : 3,
  prismVisible: true,
  points: [...fieldSites(seed, south), ...fieldPatrol(seed, south, 20)].map(
    (t) => ({ ...t, y: t.z }),
  ),
});
function setup(s = scene()) {
  const world = { players: {}, receipts: [] };
  for (const id of ["Owner", "Pip", "Tern", "Seal"])
    world.players[id] = { id, name: id, balance: 0, bag: {} };
  const [owner, p, other, stranger] = Object.values(world.players);
  const at = (a, id) => {
    const t = s.points.find((p) => p.id === id);
    Object.assign(a, { x: t.x, y: t.y });
  };
  const act = (a, cmd, params = {}) => questAction(world, a, s, cmd, params);
  const view = (a) => questView(world, a, s);
  view(owner);
  return { p, owner, other, stranger, world, act, view, at };
}
test("source inventory and live field catalog match requested category counts", () => {
  const actors = data("../server/data/actors/plzen.json").actors,
    templates = questTemplateCatalog().templates;
  const bank = data("../server/data/monster-quiz.json");
  assert.equal(actors.length, 11);
  assert.equal(templates.length, 8);
  assert.equal(bank.lore.length, 16);
  assert.equal(bank.cities.plzen.length, 15);
  const s = scene(),
    { p, at, act, view, world } = setup(s);
  assert.equal(view(p).types.length, 10);
  assert.equal(view(p).formats.length, 5);
  assert.equal(view(p).maps.length, 8);
  assert.equal(
    view(p).jobs.filter((j) => j.id.startsWith("guild-")).length,
    10,
  );
  at(p, "wisp");
  assert.ok(!playerScene(world, p, s).points.some((t) => t.id === "wisp"));
  act(p, "investigate-glint");
  assert.equal(view(p).actors.length, 11);
  for (const a of view(p).actors) {
    at(p, a.id);
    assert.match(act(p, "speak", { id: a.id }), new RegExp(a.name));
  }
  assert.equal(
    questView(world, p, { ...s, prismVisible: false }).actors.length,
    10,
  );
});
test("authored landmark decks give four distinct options and the current site first, across both hemispheres", () => {
  for (const south of [false, true])
    for (const seed of [12, 13, 14, 15]) {
      const s = scene(seed, south),
        local = fieldPlaces(s);
      assert.equal(fieldLore.length, 16);
      assert.equal(fieldAuras.length, 6);
      assert.equal(local.length, south ? 17 : 15);
      for (const deck of [fieldLore, fieldAuras, local]) {
        assert.equal(new Set(deck.map((q) => q.id)).size, deck.length);
        for (const q of deck) {
          assert.equal(new Set(q.choices).size, 4, q.prompt);
          assert.ok(q.choices.includes(q.answer));
        }
      }
      assert.equal(local.find((q) => q.id === "signal").answer, String(s.fins));
      for (const [foe, anchor] of [
        ["guardian", "guardian"],
        ["roamer1", "gate"],
        ["roamer2", "vent1"],
        ["wisp", "wisp"],
        ["boss", "boss"],
      ]) {
        const questions = fieldQuestions(s, foe);
        assert.equal(questions[0].id, anchor);
        assert.equal(new Set(questions.map((q) => q.id)).size, 3);
      }
      const { p, at, act, view } = setup(s);
      at(p, "guardian");
      act(p, "encounter", { id: "guardian", kind: "quiz" });
      const f = view(p).fight;
      assert.ok(f.prompt && f.choices.length === 4);
      assert.equal(f.answer, undefined);
    }
});
test("duel ring validates ordering, reach and published commitment then reveals the original picks", (t) => {
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const { p, at, act, view } = setup();
  at(p, "guardian");
  act(p, "encounter", { id: "guardian", kind: "duel" });
  const pub = view(p).fight;
  assert.equal(pub.tendency, "guard");
  assert.match(pub.commitment, /^[0-9a-f]{64}$/);
  assert.equal(pub.picks, undefined);
  assert.throws(() => act(p, "duel-tap"), /Choose a stance/);
  const f = p.questBook.scenes.north.fight;
  while (view(p).fight) {
    const counter = { strike: 1, guard: 2, trick: 0 }[f.duel.picks[f.step]];
    act(p, "move-rune", { value: counter });
    assert.throws(() => act(p, "move-rune", { value: counter }), /ring first/);
    assert.throws(() => act(p, "duel-tap"), /Wait/);
    clock = f.pulseAt;
    at(p, "market");
    assert.throws(() => act(p, "duel-tap"), /Return/);
    at(p, "guardian");
    act(p, "duel-tap");
  }
  const result = view(p).duelResult;
  assert.ok(result.won);
  assert.equal(
    createHash("sha256")
      .update(result.picks.join(",") + ":" + result.salt)
      .digest("hex"),
    pub.commitment,
  );
});
test("commissions restrict audiences and preserve authored steps and recurring rounds", (t) => {
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const { owner, p, other, stranger, act, at, view } = setup();
  for (const visibility of ["link", "private", "user", "group"]) {
    act(owner, "post-job", {
      title: visibility + " work",
      type: "chain",
      stops: ["home", "camp", "keeper"],
      target: "dock",
      visibility,
      audience: visibility === "group" ? "Pip,Tern" : "Pip",
    });
    const j = view(owner).jobs.at(-1);
    assert.ok(!view(stranger).jobs.some((t) => t.id === j.id));
    at(stranger, "home");
    assert.throws(() => act(stranger, "do-job", { job: j.id }), /unavailable/);
    if (j.invite) {
      assert.ok(!view(p).jobs.some((t) => t.id === j.id));
      if (visibility === "private")
        assert.throws(() => act(p, "open-job", { code: j.id }), /unavailable/);
      act(p, "open-job", { code: "#job=" + j.invite });
    }
    assert.equal(
      view(other).jobs.some((t) => t.id === j.id),
      visibility === "group",
    );
    for (const id of ["home", "camp", "keeper", "dock"]) {
      const status = view(p).jobs.find((t) => t.id === j.id);
      assert.equal(status.target, id);
      assert.equal(status.totalSteps, 4);
      at(p, id);
      act(p, "do-job", { job: j.id });
    }
    assert.ok(view(p).jobs.find((t) => t.id === j.id).done);
  }
  act(owner, "post-job", {
    title: "Three watches",
    type: "recurring",
    rounds: 3,
    target: "camp",
  });
  const job = view(owner).jobs.at(-1).id;
  at(p, "camp");
  for (let i = 0; i < 3; i++) {
    act(p, "do-job", { job });
    if (i < 2) assert.throws(() => act(p, "do-job", { job }), /30 seconds/);
    clock += 30000;
  }
  assert.ok(view(p).jobs.find((j) => j.id === job).done);
  at(owner, "home");
  act(owner, "add-secret", {
    title: "Secret route",
    text: "A chipped compass",
    kind: "route",
    stops: ["keeper", "dock", "altar"],
    target: "home",
  });
  const chart = view(owner).secrets.at(-1).id;
  at(p, "home");
  assert.throws(() => act(p, "seek-secret", { id: chart }), /Move closer/);
  for (const id of ["keeper", "dock", "altar", "home"]) {
    assert.equal(view(p).secrets.find((s) => s.id === chart).target, id);
    at(p, id);
    act(p, "seek-secret", { id: chart });
  }
  assert.equal(
    view(p).secrets.find((s) => s.id === chart).reveal,
    "A chipped compass",
  );
});

test("solo and four-person voyages retain seed across SQLite reopening; a noncontributor exits independently", async (t) => {
  const [
    { openDatabase },
    { createLayerStore },
    { mkdtempSync, rmSync },
    { tmpdir },
    { join },
    { randomUUID },
  ] = await Promise.all([
    import("../server/database.mjs"),
    import("../server/layer/store.mjs"),
    import("node:fs"),
    import("node:os"),
    import("node:path"),
    import("node:crypto"),
  ]);
  const before = process.env.GOTCHIVERSE_LOCAL;
  process.env.GOTCHIVERSE_LOCAL = "1";
  const folder = mkdtempSync(join(tmpdir(), "gv-mvp-")),
    file = join(folder, "voyages.sqlite");
  let db = openDatabase(file),
    store = createLayerStore(db),
    game = store.gotchiverse;
  t.after(() => {
    db.close();
    rmSync(folder, { recursive: true, force: true });
    if (before === undefined) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = before;
  });
  const crew = ["Captain", "Pilot", "Watcher", "Scout", "Outsider"].map(
    (name) => ({ id: name, name }),
  );
  for (const a of crew) {
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
      a.id,
      a.name,
      Date.now(),
    );
    store.expedition.enter(a);
  }
  const pose = (actor, x, z) =>
    db
      .prepare(
        "UPDATE ml_explorers SET x=?,z=?,y=15,seen_at=? WHERE player_id=? AND layer=?",
      )
      .run(x, z, Date.now(), actor.id, game.status(actor).id);
  const action = (a, cmd, payload = {}) =>
    game.action(a, {
      action: cmd,
      payload,
      requestId: randomUUID(),
      scope: game.status(a).id,
    });
  for (const a of crew) pose(a, 12.5, 112.5);
  const leg = action(crew[0], "depart").world;
  assert.deepEqual(game.state(crew[0]).crew, ["Captain"]);
  const soloNext = action(crew[0], "continue").world;
  assert.notEqual(soloNext.id, leg.id);
  for (const a of crew.slice(1, 4)) action(a, "join", { code: leg.code });
  assert.throws(() => action(crew[4], "join", { code: leg.code }), /full/);
  db.close();
  db = openDatabase(file);
  store = createLayerStore(db);
  game = store.gotchiverse;
  for (const a of crew.slice(0, 4)) assert.deepEqual(game.status(a), soloNext);
  assert.equal(game.status(crew[4]).south, false);
  const target = fieldSites(soloNext.seed, true).find((p) => p.id === "signal"),
    fins = String(frontierBiome(soloNext.seed).fins);
  assert.throws(
    () => action(crew[0], "field-step", { id: "clue", answer: fins }),
    /Move closer/,
  );
  pose(crew[0], target.x, target.z);
  assert.throws(
    () => action(crew[0], "field-step", { id: "clue", answer: "9" }),
    /Observe/,
  );
  assert.ok(
    action(crew[0], "field-step", {
      id: "clue",
      answer: fins,
    }).quests.maps.find((q) => q.id === "clue").done,
  );
  assert.ok(!game.state(crew[1]).quests.maps.find((q) => q.id === "clue").done);
  action(crew[0], "survey-signal");
  pose(crew[0], 12.5, 192.5);
  action(crew[1], "return");
  assert.equal(game.state(crew[1]).bag["Expedition seal"], undefined);
  assert.equal(game.state(crew[0]).crew.length, 3);
  const home = action(crew[0], "return");
  assert.equal(home.bag["Expedition seal"], 1);
  assert.equal(home.world.south, false);
  assert.equal(game.state(crew[2]).world.id, soloNext.id);
});
