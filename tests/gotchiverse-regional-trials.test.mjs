import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createGotchiverse } from "../server/layer/gotchiverse.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { regionalSites } from "../server/layer/regional-sites.mjs";
import { column, forEachFeature } from "../server/layer/world.mjs";
import { wornWearables, WEARABLES } from "../server/gotchi-wearables.mjs";
import traits from "../server/layer/region-wearable-modifiers.json" with { type: "json" };

function fixture(t) {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  let now = Date.now();
  createLayerStore(db, { now: () => now }); // Native presence schema.
  const game = createGotchiverse(db, () => now),
    player = { id: "Tern", name: "Tern" };
  db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
    player.id,
    player.name,
    now,
  );
  const h = game.status(player),
    sites = regionalSites(h.seed);
  const at = (name, dy = 0) => {
    const s =
      typeof name === "string" ? sites.find((s) => s.id === name) : name;
    db.prepare(
      "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES (?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
    ).run(h.id, player.id, s.x, s.y + dy, s.z, now);
  };
  const action = (action, payload = {}, requestId = randomUUID()) =>
    game.action(player, { scope: h.id, action, payload, requestId });
  return {
    db,
    game,
    player,
    sites,
    h,
    at,
    action,
    view: () => game.state(player),
    advance: (ms) => (now += ms),
  };
}
const counters = { lunge: "counter", charge: "sidestep", sweep: "brace" };

test("issued PvE rounds require the real site and elevation, survive reconnect, loss and races, and award one canonical map clone", (t) => {
  const { game, db, player, h, at, action, view, advance } = fixture(t);
  at("fud-chimes");
  assert.throws(
    () => action("regional-start", { site: "tide-spar" }),
    /Approach/,
  );
  at("tide-spar", 5);
  assert.equal(
    view().trials.sites.find((s) => s.id === "tide-spar").near,
    false,
  );
  assert.throws(
    () => action("regional-start", { site: "tide-spar" }),
    /Approach/,
  );
  at("tide-spar");
  advance(16000);
  assert.throws(
    () => action("regional-start", { site: "tide-spar" }),
    /Reconnect/,
  );
  at("tide-spar");
  let f = action("regional-start", { site: "tide-spar" }).trials.fight;
  assert.throws(
    () => action("regional-start", { site: "tide-spar" }),
    /current bout/,
  );
  at("arena-spar");
  assert.throws(
    () => action("regional-move", { token: f.token, choice: "brace" }),
    /Approach/,
  );
  at("tide-spar");
  const payload = { token: f.token, choice: "counter" },
    receipt = randomUUID();
  f = action("regional-move", payload, receipt).trials.fight;
  assert.equal(
    action("regional-move", payload, receipt).trials.fight.token,
    f.token,
  );
  assert.throws(() => action("regional-move", payload), /changed/);
  assert.equal(f.hp, 2);
  f = action("regional-move", { token: f.token, choice: "counter" }).trials
    .fight;
  assert.equal(f.phase, "lost");
  assert.equal(view().trials.equipment.items.length, 0);
  f = action("regional-start", { site: "tide-spar" }).trials.fight;
  while (f.phase === "active")
    f = action("regional-move", { token: f.token, choice: counters[f.intent] })
      .trials.fight;
  assert.equal(f.phase, "won");
  let state = view();
  const hat = state.trials.equipment.items.find((i) => i.id === 1);
  assert.equal(hat.source, "regional-clone");
  assert.equal(hat.verified, false);
  assert.deepEqual(hat.modifiers, { AGG: 1 });
  assert.equal(state.balance, 0);
  assert.deepEqual(state.receipts, []);
  assert.equal(state.trials.wins["tide-spar"], 1);
  assert.throws(
    () => action("regional-equip", { id: 5, equipped: true }),
    /Find this wearable/,
  );
  action("regional-equip", { id: 1, equipped: true });
  assert.deepEqual(
    wornWearables(db, player.id).map((i) => [i.id, i.verified]),
    [[1, false]],
  );
  action("regional-kit", { item: "Tide Buckle" });
  assert.throws(
    () => action("regional-kit", { item: "Root Bell" }),
    /Earn this field/,
  );
  at("arena-spar");
  f = action("regional-start", { site: "arena-spar" }).trials.fight;
  const first = f.enemyHp;
  f = action("regional-move", { token: f.token, choice: "counter" }).trials
    .fight;
  assert.equal(f.enemyHp, first - 3);
  f = action("regional-move", { token: f.token, choice: "counter" }).trials
    .fight;
  assert.equal(f.hp, 3);
  while (f.phase === "active")
    f = action("regional-move", { token: f.token, choice: counters[f.intent] })
      .trials.fight;
  assert.equal(f.phase, "won");
  state = createGotchiverse(db).state(player);
  assert.equal(state.trials.equipment.fieldItem, "Tide Buckle");
  assert.equal(
    state.trials.equipment.items.find((i) => i.id === 5).verified,
    false,
  );
  assert.deepEqual(
    state.trials.equipment.items.find((i) => i.id === 5).modifiers,
    { AGG: 1, SPK: 1 },
  );
  assert.equal(h.id, game.status(player).id);
});

test("FUD clues are physically readable, ordered touches require each actual root, and stale tokens cannot advance twice", (t) => {
  const { at, action, h, sites, view } = fixture(t);
  const roots = sites.filter((s) => s.id==="fud-chimes" || s.kind==="root");
  for (const s of roots) {
    const x = Math.floor(s.x),
      z = Math.floor(s.z);
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++)
        assert.equal(column(h.seed, x + dx, z + dz, true).height, 14);
    forEachFeature(h.seed, x - 2, z - 2, x + 3, z + 3, (_x, y) =>
      assert.ok(y < 15 || y > 20),
    );
  }
  at("fud-one");
  assert.throws(() => action("regional-chime-start"), /Approach/);
  at("fud-chimes");
  let ch = action("regional-chime-start").trials.chimes;
  assert.match(ch.clue, /fewest rings/);
  assert.throws(
    () => action("regional-chime", { site: "fud-one", token: ch.token }),
    /Approach/,
  );
  at("fud-two");
  ch = action("regional-chime", { site: "fud-two", token: ch.token }).trials
    .chimes;
  assert.equal(ch.step, 0);
  for (const id of ["fud-one", "fud-two", "fud-three"]) {
    at(id);
    const a = { site: id, token: ch.token };
    ch = action("regional-chime", a).trials.chimes;
    assert.throws(() => action("regional-chime", a), /sequence changed/);
  }
  assert.equal(ch.complete, true);
  assert.deepEqual(view().trials.equipment.fieldItems, ["Root Bell"]);
  action("regional-kit", { item: "Root Bell" });
  at("tide-spar");
  const f = action("regional-start", { site: "tide-spar" }).trials.fight;
  assert.equal(
    action("regional-move", { choice: "brace", token: f.token }).trials.fight
      .enemyHp,
    3,
  );
});

test("verified links and found Auras supply separate optional stat effects; full official catalogue is covered", (t) => {
  const { db, player, at, action, view, advance } = fixture(t);
  assert.deepEqual(
    [...WEARABLES.keys()].sort((a, b) => a - b),
    Object.keys(traits)
      .map(Number)
      .sort((a, b) => a - b),
  );
  db.prepare(
    "INSERT INTO external_links(address,player_id,data,verified_at) VALUES (?,?,?,?)",
  ).run(
    "local-test-link",
    player.id,
    JSON.stringify({ wearables: [{ itemId: 162, quantity: "1" }] }),
    Date.now(),
  );
  while (!view().quests.actors.some((a) => a.id === "signal")) advance(45000);
  at({ x: 27.5, y: 15, z: 93.5 });
  action("speak", { id: "signal" });
  action("wear", { item: "Prism Wake" });
  const item = view().trials.equipment.items.find((i) => i.id === 162);
  assert.equal(item.source, "original");
  assert.equal(item.verified, true);
  action("regional-equip", { id: 162, equipped: true });
  at("tide-spar");
  const f = action("regional-start", { site: "tide-spar" }).trials.fight;
  assert.equal(f.maxHp, 6);
  const stop = action("regional-forfeit", { token: f.token });
  assert.equal(stop.trials.fight.phase, "lost");
  assert.deepEqual(stop.receipts, []);
});

test("a cautious Aarena brace trades vigor for chip damage against a lunge", (t) => {
  const { at, action } = fixture(t);
  at("arena-spar");
  const f = action("regional-start", { site: "arena-spar" }).trials.fight;
  assert.equal(f.intent, "lunge");
  const next = action("regional-move", { token: f.token, choice: "brace" })
    .trials.fight;
  assert.equal(next.outcome, "trade");
  assert.equal(next.hp, 3);
  assert.equal(next.enemyHp, f.enemyHp - 1);
});

test("Pitch Moth wakes at the intact cocoon, persists independently from Root Bell, and blooms only on victory", t=>{
  const {at,action,view,advance,sites,h}=fixture(t);
  assert.equal(regionalSites(h.seed,true).some(s=>s.kind==="pod"),false);
  const roostName=()=>view().trials.sites.find(s=>s.id==="fud-moth").name;
  assert.equal(roostName(),"Silken clearing");
  const pod=sites.find(s=>s.id==="fud-pod-north");
  assert.equal(pod.y,column(h.seed,Math.floor(pod.x),Math.floor(pod.z),true).height+1);
  at("fud-moth");
  assert.throws(()=>action("regional-start",{site:"fud-moth"}),/occupied cocoon/);
  assert.throws(()=>action("regional-ring-pod",{site:pod.id}),/Approach/);
  for(const id of ["fud-pod-west","fud-pod-east"]){
    at(id);action("regional-ring-pod",{site:id});assert.equal(view().trials.mothAwake,false);
  }
  at(pod,5);assert.throws(()=>action("regional-ring-pod",{site:pod.id}),/Approach/);
  at(pod);advance(16000);
  assert.throws(()=>action("regional-ring-pod",{site:pod.id}),/Reconnect/);
  at(pod);
  const receipt=randomUUID();
  action("regional-ring-pod",{site:pod.id},receipt);
  assert.equal(roostName(),"Pitch Moth");
  assert.equal(action("regional-ring-pod",{site:pod.id},receipt).trials.mothAwake,true);
  assert.throws(()=>action("regional-ring-pod",{site:pod.id}),/already open/);
  assert.equal(view().trials.chimes.started,false);
  assert.equal(!!view().trials.landmarks["fud-moth"],false);
  at("fud-moth");
  let f=action("regional-start",{site:"fud-moth"}).trials.fight;
  const old=f.token;
  f=action("regional-move",{choice:counters[f.intent],token:old}).trials.fight;
  assert.throws(()=>action("regional-move",{choice:"counter",token:old}),/changed/);
  action("regional-forfeit",{token:f.token});
  assert.equal(!!view().trials.landmarks["fud-moth"],false);
  f=action("regional-start",{site:"fud-moth"}).trials.fight;
  const tells=new Set();
  while(f.phase==="active"){
    tells.add(f.cue);
    f=action("regional-move",{choice:counters[f.intent],token:f.token}).trials.fight;
  }
  assert.equal(tells.size,3);
  assert.equal(f.phase,"won");
  const result=view();
  assert.equal(result.trials.landmarks["fud-moth"],true);
  assert.equal(result.trials.chimes.complete,false);
  assert.equal(result.trials.equipment.items.length,0);
  assert.equal(result.balance,0);
  assert.deepEqual(result.receipts,[]);
  assert.throws(()=>action("regional-start",{site:"fud-moth"}),/in bloom/);
});
