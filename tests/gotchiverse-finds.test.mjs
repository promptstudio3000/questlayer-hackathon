import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { ALCHEMICA, DAILY_FINDS, FIND_CELL, TIDE_MS, findsInCell, findsNear, rainCoins, tideOf, zoneAt, zoneTiers } from "../server/layer/gotchiverse-finds.mjs";
import { KIT } from "../server/layer/gotchiverse-economy.mjs";
import { LAYER_SHARE, simulatedRewardSource } from "../server/layer/reward-source.mjs";
import { altarDesk } from "../server/layer/great-altar.mjs";
import { atlasRegions } from "../server/layer/gotchiverse-world.mjs";
import { column, SEA_LEVEL, EQUATOR_Z } from "../server/layer/world.mjs";
import { halfOf, sunElevation } from "../server/layer/sky-clock.mjs";

const SEED = 0x51a7e;
function world(t, options = {}) {
  const previous = process.env.GOTCHIVERSE_LOCAL; process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => { if (previous === undefined) delete process.env.GOTCHIVERSE_LOCAL; else process.env.GOTCHIVERSE_LOCAL = previous; });
  const db = openDatabase(":memory:"); t.after(() => db.close());
  const clock = { tick: Date.UTC(2026, 10, 21, 9, 0, 0) };
  const g = createLayerStore(db, { now: () => clock.tick, ...options }).gotchiverse;
  const join = (name) => {
    const player = { name, id: name.toLowerCase() };
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(player.id, player.name, clock.tick);
    const scope = g.status(player).id;
    return {
      player, scope,
      stand: (at) => db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at")
        .run(scope, player.id, at.x, at.y ?? at.ground ?? 15, at.z, clock.tick),
      collect: (id) => g.collect(player, { scope, id }),
      act: (action, payload = {}, id = randomUUID()) => g.action(player, { action, payload, scope, requestId: id }),
      finds: () => g.finds(player), state: () => g.state(player),
    };
  };
  return { g, clock, join, seed: g.status({ name: "Probe", id: "probe" })?.seed };
}

test("shards are a pure function of seed, tide and cell, and always lie on dry land", () => {
  const tide = 1000;
  for (let cx = -6; cx <= 6; cx++) for (let cz = -30; cz <= 2; cz += 3) {
    const a = findsInCell(SEED, tide, cx, cz), b = findsInCell(SEED, tide, cx, cz);
    assert.deepEqual(a, b);
    for (const f of a) {
      assert.ok(ALCHEMICA.includes(f.kind) && f.amount >= 1 && [1, 2, 3].includes(f.tier));
      assert.ok(Math.floor(f.x / FIND_CELL) === cx && Math.floor(f.z / FIND_CELL) === cz);
      assert.ok(column(SEED, Math.floor(f.x), Math.floor(f.z), true).height >= SEA_LEVEL);
      assert.equal(f.tier, zoneAt(SEED, f.x, f.z).tier);
    }
  }
  const now = findsInCell(SEED, tide, 0, 0).map((f) => f.x + ":" + f.z), next = findsInCell(SEED, tide + 1, 0, 0).map((f) => f.x + ":" + f.z);
  assert.notDeepEqual(now, next, "a new tide moves the shards");
  const ids = findsNear(SEED, tide, 0, -400, 300).map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("every atlas region has a tier, the south is richer land, and the two halves never trade light", () => {
  const tiers = zoneTiers();
  assert.equal(tiers.length, atlasRegions.length);
  assert.equal(tiers.find((z) => z.id === "the-citaadel").tier, 1);
  assert.equal(tiers.find((z) => z.id === "daark-forest").tier, 2);
  assert.equal(tiers.find((z) => z.id === "laughing-peaks").tier, 3);
  assert.equal(zoneAt(SEED, 0, EQUATOR_Z + 40).tier, 2);
  assert.equal(zoneAt(SEED, 0, EQUATOR_Z + 900).tier, 3);
  assert.equal(halfOf(false), "night"); assert.equal(halfOf(true), "day");
  for (let i = 0; i <= 100; i++) assert.ok(sunElevation(i / 100) >= 0.29, "the southern sun never sets");
});

test("a shard is collected once, only from close by, within the tier and the daily satchel", (t) => {
  const { join, clock } = world(t), lark = join("Lark"), view = lark.finds();
  assert.equal(view.tier, 1); assert.equal(view.cap, DAILY_FINDS[1]); assert.equal(view.tide, tideOf(clock.tick));
  const near = findsNear(view.seed, view.tide, 12, 0, 140).filter((f) => f.tier === 1);
  const first = near[0];
  lark.stand({ x: first.x + 30, z: first.z, y: first.ground });
  assert.throws(() => lark.collect(first.id), /Walk up to the shard/);
  lark.stand(first);
  const got = lark.collect(first.id);
  assert.deepEqual(got.gained, { [first.kind]: first.amount });
  assert.equal(got.alchemica[first.kind], first.amount); assert.equal(got.count, 1);
  const again = lark.collect(first.id);
  assert.equal(again.gained, null); assert.equal(again.alchemica[first.kind], first.amount); assert.equal(again.count, 1);
  assert.ok(lark.finds().taken.includes(first.id));
  assert.throws(() => lark.collect((view.tide - 5) + ":0:0:0"), /washed away/);
  assert.throws(() => lark.collect("nonsense"), /washed away/);
  // Tier 2 land stays sealed until the (locally simulated) stake grows.
  const forest = zoneTiers().find((z) => z.id === "daark-forest");
  const sealed = findsNear(view.seed, view.tide, forest.x, forest.z, 120).find((f) => f.tier === 2);
  assert.ok(sealed, "the Daark Forest carries Tier 2 shards");
  lark.stand(sealed);
  assert.throws(() => lark.collect(sealed.id), /Tier 2 explorers/);
  assert.equal(lark.act("economy-sim-tier", { tier: 2 }).economy.tier, 2);
  lark.stand(sealed);
  assert.deepEqual(lark.collect(sealed.id).gained, { [sealed.kind]: sealed.amount });
  assert.equal(sealed.amount % 2, 0, "Tier 2 shards carry double");
  // The satchel closes at the daily cap and opens again the next day.
  const many = findsNear(view.seed, view.tide, 12, -300, 700).filter((f) => f.tier <= 2 && f.id !== first.id && f.id !== sealed.id);
  assert.ok(many.length > DAILY_FINDS[2]);
  let taken = 2;
  for (const f of many) {
    lark.stand(f);
    if (taken >= DAILY_FINDS[2]) { assert.throws(() => lark.collect(f.id), /satchel hums/); break; }
    lark.collect(f.id); taken++;
  }
  assert.equal(lark.finds().count, DAILY_FINDS[2]);
  clock.tick += 24 * 3600_000;
  assert.equal(lark.finds().count, 0);
});

test("QGOLD rain comes only out of the day's budget, first come first served, and a retry never pays twice", (t) => {
  const { join, clock } = world(t), lark = join("Lark"), linnet = join("Linnet"), view = lark.finds();
  const budget = simulatedRewardSource({}).dailyBudget();
  // The layer hands out its own tenth of the treasury's yield and no more.
  assert.equal(LAYER_SHARE, 0.1); assert.equal(budget, 80); assert.equal(simulatedRewardSource({ GOTCHI_SIM_YIELD: "1000" }).dailyBudget(), 100);
  // The fund of the Great Battle takes its tenth of the 80 first (8), the quest slots 46, then the altar's pot 10 and 16 coins of rain.
  assert.equal(view.coins.length, 16); assert.ok(view.coins.every((c) => c.amount === 1 && !c.claimed));
  assert.deepEqual(view.coins.map((c) => [c.id, c.x, c.z]), rainCoins(view.seed, new Date(clock.tick).toISOString().slice(0, 10), 16, true).map((c) => [c.id, c.x, c.z]));
  const coin = view.coins[0];
  lark.stand({ x: coin.x + 40, z: coin.z, y: coin.ground });
  assert.throws(() => lark.collect(coin.id), /Walk up to the coin/);
  lark.stand(coin);
  const paid = lark.collect(coin.id);
  assert.deepEqual(paid.gained, { qgold: 1 }); assert.equal(paid.balance, 1);
  const retry = lark.collect(coin.id);
  assert.equal(retry.gained, null); assert.equal(retry.balance, 1);
  linnet.stand(coin);
  assert.throws(() => linnet.collect(coin.id), /reached this coin first/);
  assert.throws(() => linnet.collect("rain999"), /not part of today/);
  // Everything the layer can ever pay in a day fits inside the reward source's budget.
  const state = lark.state();
  assert.equal(state.receipts.filter((r) => r.source === "rain").length, 1);
  assert.ok(state.economy.rain.total + state.economy.offering.pot + state.battle.fund <= budget);
  assert.equal(state.battle.fund, 8);
  assert.equal(state.economy.rain.left, 15);
});

test("an altar offering burns Alchemica and shares the next day's pot; kit fees return to the treasury", (t) => {
  const { join, clock } = world(t), lark = join("Lark"), linnet = join("Linnet"), view = lark.finds();
  const shards = findsNear(view.seed, view.tide, 12, -200, 500).filter((f) => f.tier === 1);
  const gather = (who, list) => { for (const f of list) { who.stand(f); who.collect(f.id); } };
  gather(lark, shards.slice(0, 60)); gather(linnet, shards.slice(60, 75));
  const wallet = lark.finds().alchemica, small = linnet.finds().alchemica;
  assert.throws(() => lark.act("economy-offer", wallet), /Carry your Alchemica to an altar/);
  lark.stand(altarDesk); linnet.stand(altarDesk);
  assert.throws(() => lark.act("economy-offer", { fud: wallet.fud + 1 }), /do not carry that much FUD/);
  assert.throws(() => lark.act("economy-offer", {}), /Choose what to offer/);
  const ticket = randomUUID();
  const offered = lark.act("economy-offer", wallet, ticket);
  assert.deepEqual(offered.alchemica, { fud: 0, fomo: 0, alpha: 0, kek: 0 });
  assert.deepEqual(lark.act("economy-offer", wallet, ticket).alchemica, { fud: 0, fomo: 0, alpha: 0, kek: 0 }, "a replayed request books nothing new");
  const mine = offered.economy.offering.mine;
  assert.ok(mine > 0); assert.equal(lark.state().economy.offering.mine, mine);
  linnet.act("economy-offer", small);
  const pot = lark.state().economy.offering.pot;
  assert.equal(pot, 10);
  assert.equal(lark.state().balance, 0, "nothing is paid before the day turns");
  clock.tick += 24 * 3600_000;
  const a = lark.state(), b = linnet.state();
  assert.ok(a.balance > b.balance && b.balance > 0, "a larger gift earns more, a smaller one still earns");
  assert.ok(a.balance + b.balance <= pot);
  assert.equal(a.economy.offering.last.paid, a.balance);
  assert.equal(lark.state().balance, a.balance, "the pot is settled once");
  // Field kit: level one costs Alchemica only; higher levels return a QGOLD fee to the treasury.
  lark.stand(altarDesk);
  assert.throws(() => lark.act("economy-craft", { item: "magnet" }), /Not enough FUD/);
  assert.throws(() => lark.act("economy-craft", { item: "nothing" }), /Unknown field kit part/);
  const fresh = findsNear(view.seed, tideOf(clock.tick), 12, -200, 700).filter((f) => f.tier === 1);
  gather(lark, fresh.slice(0, 110));
  const before = lark.finds();
  assert.ok(before.alchemica.fud >= KIT.pockets.levels[0].fud && before.alchemica.alpha >= KIT.pockets.levels[0].alpha);
  const forged = lark.act("economy-craft", { item: "pockets" });
  assert.equal(forged.economy.kit.find((k) => k.id === "pockets").level, 1);
  assert.equal(forged.alchemica.fud, before.alchemica.fud - KIT.pockets.levels[0].fud);
  assert.equal(lark.finds().cap, DAILY_FINDS[1] + 40);
  assert.equal(forged.economy.treasury, 0);
});

test("a live reward source replaces the simulation: its budget, its tiers, its ledger", (t) => {
  const ledger = [];
  const rewardSource = { id: "test-ledger", live: true, label: "Treasury", dailyBudget: () => 20, tierOf: () => 3, credit: (player, amount, receipt) => { ledger.push({ ...receipt, amount }); player.balance += amount; } };
  const { join } = world(t, { rewardSource }), lark = join("Lark"), view = lark.finds();
  assert.equal(view.simulated, false); assert.equal(view.tier, 3); assert.equal(view.cap, DAILY_FINDS[3]);
  lark.stand({ x: 12.5, y: 15, z: 1.5 });
  assert.throws(() => lark.act("economy-sim-tier", { tier: 1 }), /Tiers follow your stake/);
  // 20 a day is the layer's own share: quests take what fits, the rest is pot and rain.
  const state = lark.state();
  assert.ok(view.coins.length + state.economy.offering.pot <= 20);
  const coin = view.coins[0];
  lark.stand(coin); lark.collect(coin.id);
  assert.equal(ledger.length, 1); assert.equal(ledger[0].source, "rain"); assert.equal(ledger[0].amount, 1);
  assert.match(ledger[0].id, /^rain:\d{4}-\d\d-\d\d:rain0$/);
});
