// The pouch, the Portal Bank and the Lickquidators who hunt in Tier 2 and 3 land: the pure rules,
// a measured walk for each kind of explorer, and the whole loop through the local server
// (a fall from the presence check, the swallowed half won back with bonks, a deposit at the bank).
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { BANK, HUNT, TITHE, WAKES, atBank, atRisk, carriedOf, huntBonked, huntStep, huntView, huntingGround, pouchAction, reclaim, settlePouch, titheOf } from "../server/layer/gotchiverse-pouch.mjs";
import { UNSAFE } from "../server/layer/gotchiverse-games.mjs";
import { WARDS, lickSpot, licksNear } from "../server/layer/gotchiverse-wild.mjs";
import { TIDE_MS, zoneTiers } from "../server/layer/gotchiverse-finds.mjs";
import { EQUATOR_Z } from "../server/layer/world.mjs";
import { DEFAULT_LAYER, layerById } from "../server/layer/layers.mjs";
import { simulateHunt } from "../scripts/simulate-gotchiverse-hunt.mjs";

const SEED = layerById(DEFAULT_LAYER).seed, TIDE = 1000, T0 = TIDE * TIDE_MS + 60_000;
const forest = zoneTiers().find((z) => z.id === "daark-forest");
/** A Lickquidator of Tier 2 land whose whole beat lies on the hunting ground. */
function prowler(kind = "soldier", tide = TIDE, seed = SEED) {
  const lick = licksNear(seed, tide, forest.x, forest.z, 320).find((l) => l.tier === 2 && l.kind === kind && huntingGround(seed, l.x, l.z) === 2
    && [0, 1, 2, 3].every((q) => huntingGround(seed, l.x + l.rx * Math.cos(q * 1.57), l.z + l.rz * Math.sin(q * 1.57)) === 2));
  assert.ok(lick, "a " + kind + " prowls the Daark Forest");
  return lick;
}
const explorer = () => ({ alchemica: { fud: 100, fomo: 40, alpha: 10, kek: 5 }, banked: { fud: 20, fomo: 0, alpha: 0, kek: 0 } });
/** Walks `path(start, seconds)` from the Lickquidator's spot at T0, one sample every `every` ms, until a fall or `seconds`. */
function walk(p, lick, path, { tier = 2, seconds = 16, every = 700, onSample = null } = {}) {
  const ctx = { seed: SEED, tide: TIDE, tier, marks: {} }, start = lickSpot(lick, T0 / 1000, 0);
  let licks = 0, fell = null, told = 0;
  for (let at = T0; at <= T0 + seconds * 1000; at += every) {
    const q = path(start, (at - T0) / 1000);
    const step = huntStep(p, { x: q.x, z: q.z, at }, ctx);
    licks += step.licks;
    told += huntView(p, ctx, at).hunters.filter((h) => h.tell !== null).length;
    onSample?.(p, at);
    if (step.fell) { fell = step.fell; break; }
  }
  return { licks, fell, told };
}

test("the pouch holds what is gained, a price is paid from the pouch first, and what was owned before counts as banked", () => {
  const p = settlePouch({ alchemica: { fud: 50, fomo: 8, alpha: 0, kek: 1 } });
  assert.deepEqual(p.banked, { fud: 50, fomo: 8, alpha: 0, kek: 1 }, "nothing gathered before the pouch is put at risk");
  assert.deepEqual(carriedOf(p), { fud: 0, fomo: 0, alpha: 0, kek: 0 });
  p.alchemica.fud += 30; p.alchemica.kek += 2;
  assert.deepEqual(carriedOf(settlePouch(p)), { fud: 30, fomo: 0, alpha: 0, kek: 2 });
  // A forge asks 45 FUD and 1 KEK: 30 FUD and the KEK come out of the pouch, 15 FUD out of the bank.
  p.alchemica.fud -= 45; p.alchemica.kek -= 1;
  settlePouch(p);
  assert.deepEqual(p.banked, { fud: 35, fomo: 8, alpha: 0, kek: 1 });
  assert.deepEqual(carriedOf(p), { fud: 0, fomo: 0, alpha: 0, kek: 1 });
  assert.deepEqual(settlePouch({}).banked, { fud: 0, fomo: 0, alpha: 0, kek: 0 }, "a new explorer starts empty");
});

test("the Portal Bank takes the whole pouch in the hall of the Great Portal and keeps a tenth, rounded down, for its war chest", () => {
  const w = {}, p = settlePouch(explorer()), hall = { x: BANK.x, y: BANK.y, z: BANK.z }, night = { seed: SEED, south: false };
  assert.equal(TITHE, 10);
  assert.deepEqual(titheOf({ fud: 80, fomo: 40, alpha: 10, kek: 9 }), { fud: 8, fomo: 4, alpha: 1, kek: 0 });
  assert.throws(() => pouchAction(w, p, night, { x: 12.5, y: 15, z: 1.5 }, "pouch-bank"), /Portal Bank/, "Lantern Court is no bank");
  assert.throws(() => pouchAction(w, p, { ...night, south: true }, hall, "pouch-bank"), /Portal Bank/, "a voyage carries no bank");
  assert.ok(atBank(night, { x: BANK.x + 10, y: 15, z: BANK.z - 9 }) && !atBank(night, { x: BANK.x, y: 15, z: BANK.z + 17 }));
  assert.match(pouchAction(w, p, night, hall, "pouch-bank"), /^The Portal keeps its tenth for the defence of the realm: 8 FUD, 4 FOMO, 1 ALPHA\. Everything else rests safe in the Portal Bank\.$/);
  assert.deepEqual(p.alchemica, { fud: 92, fomo: 36, alpha: 9, kek: 5 });
  assert.deepEqual(p.banked, p.alchemica);
  assert.deepEqual(w.defence, { fud: 8, fomo: 4, alpha: 1, kek: 0 });
  assert.throws(() => pouchAction(w, p, night, hall, "pouch-bank"), /pouch is empty/);
  p.alchemica.kek += 3;
  assert.match(pouchAction(w, p, night, hall, "pouch-bank"), /waives its tenth/);
  assert.deepEqual(w.defence, { fud: 8, fomo: 4, alpha: 1, kek: 0 });
});

test("Lickquidators hunt only beyond the wards in Tier 2 and 3 land of the Night half, and only explorers who can fight them", () => {
  assert.equal(huntingGround(SEED, 12.5, 1.5), 0, "Lantern Court");
  assert.equal(huntingGround(SEED, BANK.x, BANK.z), 0, "the Great Portal");
  for (const [x, z, r] of WARDS) assert.equal(huntingGround(SEED, x + r - 1, z), 0, "inside a ward");
  assert.equal(huntingGround(SEED, forest.x, forest.z), 2, "the Daark Forest");
  assert.equal(huntingGround(SEED, forest.x, 2 * EQUATOR_Z - forest.z), 0, "its twin on the Day half");
  assert.equal(huntingGround(SEED, zoneTiers().find((z) => z.id === "yield-fields").x, zoneTiers().find((z) => z.id === "yield-fields").z), 0, "Tier 1 land");
  assert.ok(atRisk(SEED, forest.x, forest.z, 2) && atRisk(SEED, forest.x, forest.z, 3) && !atRisk(SEED, forest.x, forest.z, 1));
  const lick = prowler();
  assert.deepEqual(walk(explorer(), lick, (s) => ({ x: s.x + 2.9, z: s.z }), { tier: 1 }), { licks: 0, fell: null, told: 0 }, "a Tier 1 explorer is left alone");
});

test("three licks fell a gotchi that stands still: half of each kind in the pouch is swallowed, the bank is untouched", () => {
  const lick = prowler(), p = explorer(), result = walk(p, lick, (s) => ({ x: s.x + 2.9, z: s.z }));
  assert.equal(result.licks, 3);
  assert.ok(result.told >= 3, "every lick is told first");
  assert.ok(result.fell, "the gotchi falls");
  const seconds = (result.fell.at - T0) / 1000;
  assert.ok(seconds > 7 && seconds < 11, "about nine seconds of standing still: " + seconds);
  assert.deepEqual(result.fell.loot, { fud: 40, fomo: 20, alpha: 5, kek: 2 });
  assert.deepEqual(p.alchemica, { fud: 60, fomo: 20, alpha: 5, kek: 3 });
  assert.deepEqual(p.banked, { fud: 20, fomo: 0, alpha: 0, kek: 0 });
  assert.equal(result.fell.lick, lick.id);
  assert.deepEqual(p.spill, { lick: lick.id, loot: result.fell.loot, at: result.fell.at });
  const nearest = WAKES.reduce((a, b) => (Math.hypot(a.x - lick.x, a.z - lick.z) < Math.hypot(b.x - lick.x, b.z - lick.z) ? a : b));
  assert.equal(result.fell.wake.name, nearest.name, "the gotchi wakes in the nearest ward");
  assert.equal(p.hunt.hearts, HUNT.hearts);
  assert.deepEqual(huntView(p, { seed: SEED, tide: TIDE, tier: 2 }, result.fell.at).spill.loot, result.fell.loot);
});

test("walking away does not shake a hunter off, running does, and a bonk cancels the lick it was telling", () => {
  for (const kind of ["soldier", "speedy"]) {
    const lick = prowler(kind);
    assert.equal(walk(explorer(), lick, (s, t) => ({ x: s.x + 2.9 + 4.6 * t, z: s.z })).licks, 3, kind + ": a walking gotchi is caught");
    assert.equal(walk(explorer(), lick, (s, t) => ({ x: s.x + 8.5 * t, z: s.z }), { seconds: 12 }).licks, 0, kind + ": a running gotchi gets away");
    // Every tell is answered with a bonk (the browser bonks on touch): no lick ever lands.
    const p = explorer();
    const fought = walk(p, lick, (s) => ({ x: s.x + 2.9, z: s.z }), { onSample: (q, at) => { for (const [id, h] of Object.entries(q.hunt.hunters)) if (h.tell !== null) huntBonked(q, id, at); } });
    assert.equal(fought.licks, 0, kind + ": bonks in time keep the hearts");
  }
});

test("hearts come back one every twenty seconds and all at once in a ward; a hunt gives up after twelve seconds", () => {
  const lick = prowler(), p = explorer();
  walk(p, lick, (s) => ({ x: s.x + 2.9, z: s.z }), { seconds: 2.1 });
  assert.equal(p.hunt.hearts, 2);
  const ctx = { seed: SEED, tide: TIDE, tier: 2 };
  assert.equal(huntView(p, ctx, p.hunt.calm + HUNT.regenMs - 1).hearts, 2);
  assert.equal(huntView(p, ctx, p.hunt.calm + HUNT.regenMs).hearts, 3);
  const q = explorer();
  walk(q, lick, (s) => ({ x: s.x + 2.9, z: s.z }), { seconds: 2.1 });
  huntStep(q, { x: 12.5, z: 1.5, at: T0 + 60_000 }, { ...ctx, marks: {} });
  huntStep(q, { x: 12.5, z: 2.5, at: T0 + 60_700 }, { ...ctx, marks: {} });
  assert.equal(q.hunt.hearts, 3, "Lantern Court mends every heart");
  // Running in a ring round the beat at a pace the hunter matches: the hunt still ends.
  const r = explorer(), start = lickSpot(lick, T0 / 1000, 0);
  let longest = 0;
  for (let at = T0; at <= T0 + 30_000; at += 700) {
    const a = (at - T0) / 4000;
    huntStep(r, { x: start.x + 6 * Math.cos(a), z: start.z + 6 * Math.sin(a), at }, { ...ctx, marks: {} });
    for (const h of Object.values(r.hunt.hunters)) longest = Math.max(longest, at - h.since);
  }
  assert.ok(longest <= HUNT.giveUpMs + HUNT.tellMs + 700, "no hunt lasts much past twelve seconds: " + longest);
});

test("the Lickquidator that felled the gotchi gives back all it swallowed when banished before the tide turns", () => {
  const lick = prowler(), p = explorer(), { fell } = walk(p, lick, (s) => ({ x: s.x + 2.9, z: s.z }));
  assert.equal(reclaim(p, "lk:" + TIDE + ":0:0:0", TIDE), null, "another Lickquidator holds nothing");
  assert.equal(reclaim(p, lick.id, TIDE + 1), null, "the next tide washes the debt away");
  assert.equal(p.spill, null);
  const q = explorer(), again = walk(q, lick, (s) => ({ x: s.x + 2.9, z: s.z }));
  assert.match(reclaim(q, lick.id, TIDE), /^It coughs up all it swallowed: 40 FUD, 20 FOMO, 5 ALPHA, 2 KEK\.$/);
  assert.deepEqual(q.alchemica, explorer().alchemica);
  assert.deepEqual(fell.loot, again.fell.loot);
  // A second fall in the same tide: the newest Lickquidator holds everything swallowed.
  const r = explorer(), other = prowler("speedy");
  r.spill = { lick: other.id, loot: { fud: 6, fomo: 0, alpha: 0, kek: 0 }, at: T0 - 5000 };
  const second = walk(r, lick, (s) => ({ x: s.x + 2.9, z: s.z }));
  assert.equal(r.spill.lick, lick.id);
  assert.deepEqual(second.fell.loot, { fud: 46, fomo: 20, alpha: 5, kek: 2 });
  assert.equal(reclaim(r, other.id, TIDE), null, "the first one has passed it on");
  assert.match(reclaim(r, lick.id, TIDE), /46 FUD, 20 FOMO, 5 ALPHA, 2 KEK/);
});

test("measured walks in Tier 2 land: who answers a hunt never falls, who ignores it falls often", () => {
  // The full measurement is scripts/simulate-gotchiverse-hunt.mjs (24 hours a tier); this is a short slice of it.
  const sessions = (profile) => [1, 2, 3].map((roll) => simulateHunt({ profile, tier: 2, minutes: 20, tide: TIDE + roll, roll }));
  const falls = (profile) => sessions(profile).reduce((n, s) => n + s.falls, 0);
  assert.equal(falls("fighter"), 0, "bonking every hunter keeps the pouch whole");
  assert.equal(falls("runner"), 0, "running keeps ahead of every hunter");
  const careless = sessions("careless"), average = falls("average");
  const fell = careless.reduce((n, s) => n + s.falls, 0);
  assert.ok(fell >= 4, "a gotchi that never looks round falls often: " + fell + " in an hour");
  assert.ok(average * 3 <= fell, "running from a glowing tongue saves most falls: " + average + " against " + fell);
  for (const s of careless) assert.equal(s.carried + s.swallowed, s.gathered, "nothing gathered vanishes within the tide: it is carried or held by a Lickquidator");
});

/** The local server: explorers, presence, actions and the saved world. */
function world(t) {
  const previous = process.env.GOTCHIVERSE_LOCAL; process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => { if (previous === undefined) delete process.env.GOTCHIVERSE_LOCAL; else process.env.GOTCHIVERSE_LOCAL = previous; });
  const db = openDatabase(":memory:"); t.after(() => db.close());
  const clock = { tick: T0 };
  const store = createLayerStore(db, { now: () => clock.tick }), g = store.gotchiverse;
  const player = { name: "Ada", id: "ada" };
  db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(player.id, player.name, clock.tick);
  const scope = g.status(player).id;
  const stand = (at) => db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at")
    .run(scope, player.id, at.x, at.y ?? 15, at.z, clock.tick);
  const patch = (change) => {
    const w = JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
    change(w.players.ada, w);
    db.prepare("UPDATE gv.gv_local_state SET body=? WHERE id=1").run(JSON.stringify(w));
  };
  const read = () => JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
  return {
    clock, scope, stand, patch, read,
    visit: (at) => store.visit(player, { layer: scope, expedition: true, x: at.x, y: at.y, z: at.z }),
    act: (action, payload = {}) => g.action(player, { action, payload, scope, requestId: randomUUID() }),
    bonk: (id) => g.bonk(player, { scope, id }), state: () => g.state(player),
  };
}

test("through the server: hunted on the walk, felled, set down in a ward, the swallowed half won back, the pouch banked", (t) => {
  const s = world(t), tide = Math.floor(T0 / TIDE_MS), lick = prowler("soldier", tide);
  s.stand({ x: 12.5, z: 1.5 });
  s.patch((p) => { p.simTier = 2; p.alchemica = { fud: 100, fomo: 40, alpha: 10, kek: 5 }; p.banked = { fud: 20, fomo: 0, alpha: 0, kek: 0 }; });
  // Out on the hunting ground no Guild game begins.
  const spot = () => { const o = lickSpot(lick, s.clock.tick / 1000, 0); return { x: o.x + 2.9, y: lick.ground, z: o.z }; };
  s.stand(spot());
  assert.throws(() => s.act("game-start", { game: "hop" }), (e) => e.message === UNSAFE && e.status === 409);
  assert.equal(s.state().games.safe, false);
  let reply = null, first = null;
  const here = spot();
  for (let n = 0; n < 30; n++) {
    reply = s.visit(here);
    first ??= reply.hunt?.hunters.length ? reply.hunt : null;
    if (reply.hunt?.fell) break;
    s.clock.tick += 700;
  }
  assert.ok(first && first.risk && first.hearts === 3, "the presence reply carries the hunt");
  assert.ok(reply.hunt.fell, "the gotchi falls");
  assert.deepEqual(reply.hunt.fell.loot, { fud: 40, fomo: 20, alpha: 5, kek: 2 });
  assert.deepEqual({ x: reply.corrected.x, z: reply.corrected.z }, { x: reply.hunt.wake.x, z: reply.hunt.wake.z }, "the browser is told where to wake");
  assert.deepEqual(reply.hunt.alchemica, { fud: 60, fomo: 20, alpha: 5, kek: 3 });
  const state = s.state();
  assert.equal(state.hunt.spill.lick, lick.id);
  assert.deepEqual(state.pouch.carried, { fud: 40, fomo: 20, alpha: 5, kek: 3 });
  // Back to the Lickquidator, two bonks: it pops out of the realm and coughs up the swallowed half.
  let bonked = null;
  for (let n = 0; n < lick.hits; n++) {
    const at = lickSpot(lick, s.clock.tick / 1000, n);
    s.stand({ x: at.x, y: lick.ground, z: at.z });
    bonked = s.bonk(lick.id);
    s.clock.tick += 600;
  }
  assert.ok(bonked.gone);
  assert.match(bonked.message, /It coughs up all it swallowed: 40 FUD, 20 FOMO, 5 ALPHA, 2 KEK\./);
  // Home through the arch to the Portal Bank.
  s.stand({ x: BANK.x, y: BANK.y, z: BANK.z });
  const banked = s.act("pouch-bank");
  assert.match(banked.message, /^The Portal keeps its tenth for the defence of the realm: /);
  assert.equal(banked.pouch.atBank, true);
  assert.deepEqual(banked.pouch.carried, { fud: 0, fomo: 0, alpha: 0, kek: 0 });
  assert.deepEqual(banked.pouch.banked, banked.alchemica);
  assert.ok(banked.pouch.chest.fud >= 8, "the war chest grows");
  assert.deepEqual(s.read().defence, banked.pouch.chest);
  // In Lantern Court the Guild plays again.
  s.stand({ x: 12.5, z: 1.5 });
  assert.equal(s.state().games.safe, true);
  assert.match(s.act("game-start", { game: "hop" }).message, /./);
});

test("the presence check stays quiet off the hunting ground", (t) => {
  const s = world(t);
  s.stand({ x: 12.5, z: 1.5 });
  const reply = s.visit({ x: 12.5, y: 15, z: 1.5 });
  assert.equal(reply.hunt, undefined);
});
