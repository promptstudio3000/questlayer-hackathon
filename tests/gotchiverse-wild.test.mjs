// The living land: dwellers, their gifts and errands, Lickquidators and the
// cartographer's survey, played through the whole local server.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import {
  BONK_REACH, DAILY_ERRANDS, DAILY_GIFTS, EPIC_FEE, GUESTS, dwellerById, dwellerSpot, dwellersInCell, dwellersNear, errandOf, lickById, lickSpot, licksInCell, licksNear, surveyOf,
} from "../server/layer/gotchiverse-wild.mjs";
import { findsNear, tideOf } from "../server/layer/gotchiverse-finds.mjs";
import { createQuarry } from "../server/layer/hunt-game.mjs";
import { column, SEA_LEVEL, EQUATOR_Z } from "../server/layer/world.mjs";

function world(t) {
  const previous = process.env.GOTCHIVERSE_LOCAL; process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => { if (previous === undefined) delete process.env.GOTCHIVERSE_LOCAL; else process.env.GOTCHIVERSE_LOCAL = previous; });
  const db = openDatabase(":memory:"); t.after(() => db.close());
  const clock = { tick: Date.UTC(2026, 10, 21, 9, 0, 0) };
  const g = createLayerStore(db, { now: () => clock.tick }).gotchiverse;
  const join = (name) => {
    const player = { name, id: name.toLowerCase() };
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(player.id, player.name, clock.tick);
    const scope = g.status(player).id;
    return {
      player, scope,
      stand: (at) => db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at")
        .run(scope, player.id, at.x, at.ground ?? at.y ?? 15, at.z, clock.tick),
      act: (action, payload = {}, id = randomUUID()) => g.action(player, { action, payload, scope, requestId: id }),
      wild: () => g.wild(player), bonk: (id) => g.bonk(player, { scope, id }), collect: (id) => g.collect(player, { scope, id }), finds: () => g.finds(player),
    };
  };
  const patch = (id, change) => {
    const w = JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
    change(w.players[id], w);
    db.prepare("UPDATE gv.gv_local_state SET body=? WHERE id=1").run(JSON.stringify(w));
  };
  const read = () => JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
  return { clock, join, patch, read, seed: g.status({ name: "Probe", id: "probe" })?.seed, day: "2026-11-21" };
}
const SEED = 0x51a7e;

test("dwellers and Lickquidators are a pure function of the seed, stand on dry land and keep their beat", () => {
  const tide = 1000; let dwellers = 0, licks = 0;
  for (let cx = -8; cx <= 8; cx++) for (let cz = -14; cz <= 1; cz++) {
    assert.deepEqual(dwellersInCell(SEED, cx, cz), dwellersInCell(SEED, cx, cz));
    for (const d of dwellersInCell(SEED, cx, cz)) {
      dwellers++;
      assert.equal(dwellerById(SEED, d.id).name, d.name);
      assert.ok(d.z < EQUATOR_Z && column(SEED, Math.floor(d.x), Math.floor(d.z), true).height >= SEA_LEVEL);
      for (const t of [0, 7.5, 123]) { const s = dwellerSpot(d, t); assert.ok(Math.hypot(s.x - d.x, s.z - d.z) <= 3); }
    }
    assert.deepEqual(licksInCell(SEED, tide, cx, cz), licksInCell(SEED, tide, cx, cz));
    for (const l of licksInCell(SEED, tide, cx, cz)) {
      licks++;
      assert.equal(lickById(SEED, l.id).id, l.id);
      assert.ok(Math.hypot(l.x - 12, l.z - 1) >= 150, "Lantern Court is warded");
      assert.ok(Math.hypot(l.x, l.z + 700) >= 130, "the Great Portal is warded");
      assert.equal(l.hits, l.tier);
      for (const t of [0, 3, 99]) { const s = lickSpot(l, t, 1); assert.ok(Math.abs(s.x - l.x) <= l.rx + 1e-9 && Math.abs(s.z - l.z) <= l.rz + 1e-9); }
    }
  }
  assert.ok(dwellers > 100 && licks > 20, "the land is inhabited: " + dwellers + " dwellers, " + licks + " Lickquidators");
  assert.notDeepEqual(licksNear(SEED, tide, 0, -400, 500).map((l) => l.id), licksNear(SEED, tide + 1, 0, -400, 500).map((l) => l.id), "a new tide brings new prowlers");
  assert.ok(dwellersNear(SEED, 12, 1, 120).length >= 3, "a newcomer meets dwellers close to the first town");
});

test("a dweller greets with a small gift once a day, to a limit, and only face to face", (t) => {
  const { join, seed } = world(t), ada = join("Ada");
  const folk = dwellersNear(seed, 12, 1, 600).filter((d) => d.tier === 1).slice(0, DAILY_GIFTS + 1);
  assert.equal(folk.length, DAILY_GIFTS + 1);
  ada.stand({ x: folk[0].x + 40, z: folk[0].z, ground: folk[0].ground });
  assert.throws(() => ada.act("wild-talk", { id: folk[0].id }), /Walk up to/);
  ada.stand(folk[0]);
  assert.equal(ada.wild().here.id, folk[0].id);
  const first = ada.act("wild-talk", { id: folk[0].id });
  assert.match(first.message, /small gift/);
  const total = (purse) => purse.fud + purse.fomo + purse.alpha + purse.kek;
  assert.ok(total(first.alchemica) > 0);
  const again = ada.act("wild-talk", { id: folk[0].id });
  assert.doesNotMatch(again.message, /gift/);
  assert.equal(total(again.alchemica), total(first.alchemica), "one gift from each dweller a day");
  for (const d of folk.slice(1, DAILY_GIFTS)) { ada.stand(d); assert.match(ada.act("wild-talk", { id: d.id }).message, /gift/); }
  ada.stand(folk[DAILY_GIFTS]);
  const spent = ada.act("wild-talk", { id: folk[DAILY_GIFTS].id });
  assert.doesNotMatch(spent.message, /gift/, "six gifts make a day");
  assert.equal(ada.wild().gifts.left, 0);
});

test("errands pay Alchemica: gathered shards, a carried letter and a banished Lickquidator each finish theirs", (t) => {
  const { join, seed, day, clock, patch } = world(t), ada = join("Ada");
  const folk = dwellersNear(seed, 12, 1, 900).filter((d) => d.tier === 1 && d.role !== "cartographer");
  const offer = (type) => folk.map((d) => ({ d, e: errandOf(seed, d, day) })).find((o) => o.e.type === type);
  const purse = () => ada.wild().alchemica;

  const gather = offer("gather");
  ada.stand(gather.d);
  assert.equal(ada.wild().here.errand.state, "open");
  assert.match(ada.act("wild-errand", { id: gather.d.id }).message, /basket/);
  assert.equal(ada.wild().here.errand.state, "active");
  const letterGiver = offer("letter");
  ada.stand(letterGiver.d);
  assert.throws(() => ada.act("wild-errand", { id: letterGiver.d.id }), /Finish the errand you carry/);
  const shards = findsNear(seed, tideOf(clock.tick), gather.d.x, gather.d.z, 400).filter((f) => f.tier === 1).slice(0, 6);
  let last;
  for (const f of shards) { ada.stand(f); last = ada.collect(f.id); }
  assert.match(last.message, /Errand done for/);
  ada.stand(gather.d);
  const after = ada.wild();
  assert.equal(after.here.errand.state, "done");
  assert.equal(after.errands.left, DAILY_ERRANDS - 1);
  assert.throws(() => ada.act("wild-errand", { id: gather.d.id }), /nothing more to ask today/);

  ada.stand(letterGiver.d);
  ada.act("wild-errand", { id: letterGiver.d.id });
  const before = purse()[letterGiver.e.reward.kind];
  const to = dwellerById(seed, letterGiver.e.to.id);
  ada.stand(to);
  assert.equal(ada.wild().here.delivery, true);
  assert.match(ada.act("wild-talk", { id: to.id }).message, /A letter, for me/);
  assert.ok(purse()[letterGiver.e.reward.kind] >= before + letterGiver.e.reward.amount, "the letter's reward and perhaps a gift");

  const shoo = offer("shoo");
  ada.stand(shoo.d);
  ada.act("wild-errand", { id: shoo.d.id });
  const lick = licksNear(seed, tideOf(clock.tick), shoo.d.x, shoo.d.z, 1200).find((l) => l.tier === 1);
  ada.stand({ ...lickSpot(lick, clock.tick / 1000, 0), ground: lick.ground });
  const hit = ada.bonk(lick.id);
  assert.equal(hit.gone, true);
  assert.match(hit.message, /pops out of the realm.*Errand done for/);
  assert.equal(ada.wild().errands.left, 0, "three errands make a day");
  const fourth = folk.find((d) => ![gather.d.id, letterGiver.d.id, shoo.d.id].includes(d.id));
  ada.stand(fourth);
  assert.equal(ada.wild().here.errand.state, "rested");
  assert.throws(() => ada.act("wild-errand", { id: fourth.id }), /Three errands make a day/);
  void patch;
});

test("a dweller may have lost a keepsake in the Guild quarry: any lost thing dug up in a Crystal Hunt finishes the errand", (t) => {
  const { join, seed, day, read } = world(t), ada = join("Ada");
  const folk = dwellersNear(seed, 12, 1, 900).filter((d) => d.tier === 1 && d.role !== "cartographer");
  const offers = folk.map((d) => ({ d, e: errandOf(seed, d, day) })), relic = offers.find((o) => o.e.type === "relic");
  assert.ok(relic, "some dweller near the start has lost a keepsake today");
  assert.ok(offers.filter((o) => o.e.type === "gather").length > 0, "and others still ask for shards");
  assert.deepEqual([relic.e.need, relic.e.to], [1, null]);
  assert.match(relic.e.ask, /Crystal Hunt/);
  ada.stand(relic.d);
  const taken = ada.act("wild-errand", { id: relic.d.id });
  assert.match(taken.message, /keepsake/, "the promise speaks of the keepsake, not of a basket");
  assert.equal(ada.wild().errands.active.type, "relic");
  const before = ada.wild().alchemica[relic.e.reward.kind];
  const round = ada.act("game-start", { game: "hunt" }).games.round;
  assert.equal(round.face.seeker, relic.d.name);
  const spot = createQuarry(read().players.ada.games.round.seed).relic;
  ada.act("game-dig", { round: round.id, act: "d" + spot });
  const out = ada.act("game-dig", { round: round.id, act: "x" });
  assert.match(out.message, new RegExp("Errand done for " + relic.d.name));
  assert.equal(ada.wild().alchemica[relic.e.reward.kind], before + relic.e.reward.amount + (relic.e.reward.kind === "alpha" ? 1 : 0));
  assert.equal(ada.wild().errands.active, null);
});

test("a Lickquidator must be caught where it prowls, takes a bonk per tier and pays its spoils once", (t) => {
  const { join, seed, clock, patch } = world(t), ada = join("Ada"), tide = tideOf(clock.tick);
  const one = licksNear(seed, tide, 12, 1, 900).find((l) => l.tier === 1);
  const spot = lickSpot(one, clock.tick / 1000, 0);
  ada.stand({ x: spot.x + BONK_REACH + 6, z: spot.z, ground: one.ground });
  assert.throws(() => ada.bonk(one.id), /Get closer/);
  ada.stand({ ...spot, ground: one.ground });
  const count = ada.finds().count, hit = ada.bonk(one.id);
  assert.deepEqual(hit.gained, { [one.spoils.kind]: one.spoils.amount });
  assert.equal(hit.count, count + 1, "a banishment fills the satchel like a shard");
  const replay = ada.bonk(one.id);
  assert.equal(replay.gained, null);
  assert.match(replay.message, /Already banished/);
  assert.equal(ada.wild().licks[one.id].gone, true);

  const tough = licksNear(seed, tide, 0, -1700, 2500).find((l) => l.tier === 2);
  assert.ok(tough, "richer land breeds tougher Lickquidators");
  ada.stand({ ...lickSpot(tough, clock.tick / 1000, 0), ground: tough.ground });
  assert.throws(() => ada.bonk(tough.id), /Tier 2 land/);
  patch("ada", (p) => { p.simTier = 2; });
  const first = ada.bonk(tough.id);
  assert.equal(first.gone, false);
  assert.match(first.message, /1 more to go/);
  assert.throws(() => ada.bonk(tough.id), /Catch your breath|Get closer/);
  clock.tick += 1000;
  ada.stand({ ...lickSpot(tough, clock.tick / 1000, 1), ground: tough.ground });
  const second = ada.bonk(tough.id);
  assert.equal(second.gone, true);
  assert.deepEqual(second.gained, { [tough.spoils.kind]: tough.spoils.amount });
});

test("a cartographer sells one epic survey a day for QGOLD: three cairns, then a rich reward", (t) => {
  const { join, seed, day, patch, read } = world(t), ada = join("Ada");
  const mapper = dwellersNear(seed, 12, 1, 900).find((d) => d.role === "cartographer" && d.tier === 1 && surveyOf(seed, d, day, 1));
  assert.ok(mapper);
  ada.stand(mapper);
  assert.equal(ada.wild().here.survey.state, "open");
  assert.throws(() => ada.act("wild-errand", { id: mapper.id }), /surveys to sell/);
  assert.throws(() => ada.act("wild-epic-buy", { id: mapper.id }), /costs 3 QGOLD/);
  patch("ada", (p) => { p.balance = 10; });
  const treasury = read().treasury ?? 0;
  const bought = ada.act("wild-epic-buy", { id: mapper.id });
  assert.match(bought.message, /Long Survey/);
  assert.equal(bought.balance, 10 - EPIC_FEE);
  assert.equal(read().treasury, treasury + EPIC_FEE, "the fee returns to the treasury");
  assert.throws(() => ada.act("wild-epic-buy", { id: mapper.id }), /Finish the survey/);
  const survey = ada.wild().epic;
  assert.equal(survey.marks.length, 3);
  assert.throws(() => ada.act("wild-epic-mark", { n: 0 }), /Walk up to the cairn/);
  const purse = ada.wild().alchemica.fud;
  let last;
  for (const mark of survey.marks) { ada.stand(mark); last = ada.act("wild-epic-mark", { n: mark.n }); }
  assert.match(last.message, /survey is complete/);
  assert.equal(last.alchemica.fud, purse + survey.reward.fud);
  assert.equal(ada.wild().epic, null);
  ada.stand(mapper);
  assert.equal(ada.wild().here.survey.state, "rested");
  assert.throws(() => ada.act("wild-epic-buy", { id: mapper.id }), /One survey a day/);
});

test("the Day half has dwellers and daytime errands of its own, no Lickquidators, and no errand crosses the equator", (t) => {
  const { join, seed, day, clock, patch } = world(t), ada = join("Ada"), tide = tideOf(Date.UTC(2026, 10, 21, 9, 0, 0));
  const mirror = (z) => 2 * EQUATOR_Z - z, court = { x: 12, z: mirror(1) };
  const folk = dwellersNear(seed, court.x, court.z, 150), nightFolk = dwellersNear(seed, 12, 1, 150);
  assert.ok(folk.length >= 6, "the Day court has neighbours");
  assert.ok(folk.every((d) => d.z >= EQUATOR_Z && column(seed, Math.floor(d.x), Math.floor(d.z), true).height >= SEA_LEVEL));
  assert.equal(new Set([...folk, ...nightFolk].map((d) => d.id)).size, folk.length + nightFolk.length, "a dweller lives on one half");
  // The sunlit Day half is peaceful: no Lickquidators prowl past the equator, and errands never ask to shoo them.
  assert.equal(licksNear(seed, tide, court.x, court.z, 140).length, 0);
  assert.equal(licksNear(seed, tide, court.x, court.z, 700).length, 0);
  for (const d of dwellersNear(seed, court.x, court.z, 900).filter((d) => d.z >= EQUATOR_Z)) {
    const errand = errandOf(seed, d, day), survey = d.role === "cartographer" ? surveyOf(seed, d, day, 3) : null;
    if (errand) assert.notEqual(errand.type, "shoo", "no shoo errand on the sunlit Day half");
    if (errand?.to) assert.ok(errand.to.z >= EQUATOR_Z, "a letter stays on the Day half");
    for (const mark of survey?.marks ?? []) assert.ok(mark.z >= EQUATOR_Z, "a cairn stays on the Day half");
  }
  for (const d of dwellersNear(seed, 12, 80, 300).filter((d) => d.z < EQUATOR_Z)) {
    const errand = errandOf(seed, d, day), survey = d.role === "cartographer" ? surveyOf(seed, d, day, 3) : null;
    if (errand?.to) assert.ok(errand.to.z < EQUATOR_Z, "a letter stays on the Night half");
    for (const mark of survey?.marks ?? []) assert.ok(mark.z < EQUATOR_Z, "a cairn stays on the Night half");
  }
  // A greeting on the Day half is a greeting like any other.
  const host = folk.find((d) => d.role !== "cartographer");
  ada.stand(dwellerSpot(host, 0) ? { ...dwellerSpot(host, 0), ground: host.ground } : host);
  const hello = ada.act("wild-talk", { id: host.id });
  assert.match(hello.message, /small gift changes hands/);
  assert.equal(hello.wild.here.id, host.id);
  // A paid 3-QGOLD Long Survey survives UTC midnight so the explorer never loses their fee.
  const mapper = dwellersNear(seed, 12, 1, 900).find((d) => d.role === "cartographer" && d.tier === 1 && surveyOf(seed, d, day, 1));
  patch("ada", (p) => { p.balance = 10; });
  ada.stand(mapper);
  ada.act("wild-epic-buy", { id: mapper.id });
  clock.tick += 24 * 3600_000;
  assert.ok(ada.wild().epic, "paid survey persists across UTC midnight until finished");
});

test("gotchis set free from the Warden's cage in Portal Run wait in the Guild yard: the latest few, each once", (t) => {
  const w = world(t), ada = w.join("Ada");
  ada.stand({ x: 12, z: 1 });
  assert.deepEqual(ada.wild().guests, []);
  const free = (names) => w.patch("ada", (p) => { p.freed = names.map((name, i) => ({ name, day: "2026-11-21", round: "r" + i })); });
  free(["Old Quill", "Ember Mote", "Old Quill"]);
  assert.deepEqual(ada.wild().guests, ["Ember Mote", "Old Quill"], "a gotchi freed twice stands once, where it came last");
  free(["Ember Mote", ...Array.from({ length: GUESTS }, (_, i) => "Wisp " + i)]);
  const guests = ada.wild().guests;
  assert.equal(guests.length, GUESTS);
  assert.deepEqual([guests[0], guests.at(-1)], ["Wisp 0", "Wisp " + (GUESTS - 1)], "the earliest leave the yard first");
});
