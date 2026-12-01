// The Great Battle: Gate Siege on its own (the maze, the four tower families, the seven traits,
// the bank), a measured slice of the four kinds of defender, the clock of the weekly raid, the
// payout of a raid, and a whole raid through the local server (fund, summon, defence, payout).
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import {
  FOES, GUILD_PURSE, PORTAL, RIFT, SIEGE, TOWERS, WAVES, canOrder, centreOf, createRun, encodeOrders, order, parseOrders, pathOf, refusal, replay, resultOf, step,
} from "../server/layer/siege-game.mjs";
import { BATTLE, WORKS, fundShareOf, lastRaid, nextRaid, raidFor, settleRaid, worksOf } from "../server/layer/gotchiverse-battle.mjs";
import { BANK } from "../server/layer/gotchiverse-pouch.mjs";
import { DAY_BANK, WEEK_BONUS, simulateSiege } from "../scripts/simulate-gotchiverse-siege.mjs";

const at = (col, row) => row * SIEGE.cols + col;
const tick = (run, n) => { const events = []; for (let i = 0; i < n && !run.over; i++) events.push(...step(run)); return events; };

test("the field of a gate: the rift above, the Portal below, a straight way until stones are laid, never closed", () => {
  const run = createRun(7);
  assert.equal(RIFT, at(4, 0));
  assert.equal(PORTAL, at(4, 12));
  assert.equal(pathOf(run).length, SIEGE.rows);
  assert.deepEqual(run.purse, GUILD_PURSE);
  // A wall with one gap lengthens the way; the last stone of a closed wall is refused.
  for (let c = 0; c < SIEGE.cols - 1; c++) assert.ok(order(run, ["k", at(c, 4)]), "stone " + c);
  assert.ok(pathOf(run).length > SIEGE.rows + 4);
  run.purse.fud = 50;
  assert.equal(refusal(run, ["k", at(8, 4)]), "closes");
  assert.equal(refusal(run, ["k", RIFT]), "cell");
  assert.equal(refusal(run, ["k", at(0, 4)]), "taken");
  // A tower on bare ground buys its stone too; on a stone only the tower.
  const before = run.purse.fud;
  assert.ok(order(run, ["t", at(2, 6)]));
  assert.equal(before - run.purse.fud, 11);
  assert.ok(order(run, ["t", at(3, 4)]));
  assert.equal(before - run.purse.fud, 21);
  // Dismissing a tower gives half back and leaves the stone; the stone can go afterwards.
  order(run, ["s", at(3, 4)]);
  assert.ok(run.stones.has(at(3, 4)) && !run.towers.has(at(3, 4)));
  order(run, ["s", at(3, 4)]);
  assert.ok(!run.stones.has(at(3, 4)));
});

test("a foe on foot follows the shortest way left open, and no stone may be laid where it walks", () => {
  const run = createRun(11);
  order(run, ["n"]);
  tick(run, 30);
  const foe = run.foes[0];
  assert.equal(foe.foe, WAVES[0][0][0]);
  assert.equal(refusal(run, ["k", foe.to]), "trodden");
  // It walks down the open middle column towards the Portal.
  assert.equal(foe.x, centreOf(RIFT)[0]);
  assert.ok(foe.z > 0);
});

test("flyers cross straight over the maze, hidden foes are shot only where a Prism sees them, a Splitmaw falls apart", () => {
  // A Gulpwing ignores a wall right across its way.
  const run = createRun(3);
  for (let c = 0; c < SIEGE.cols - 1; c++) order(run, ["k", at(c, 2)]);
  run.wave = 5;
  run.foes.push({ id: 900, foe: "flyer", wave: 5, hp: 999, max: 999, x: 4000, z: 0, from: RIFT, to: RIFT, slow: 0, fly: true, hidden: false, seen: false, mendAt: 20 });
  run.left[5] = 1;
  let steps = 0;
  while (run.foes.length && steps++ < 400) step(run);
  assert.equal(run.leaks, 1);
  assert.ok(steps <= Math.ceil((12 * 1000) / FOES.flyer.pace) + 1, "straight down, " + steps + " ticks");
  // A Thrower does not see a Murklick until a Prism stands near.
  const dark = createRun(5);
  dark.purse = { fud: 99, fomo: 99, alpha: 99, kek: 99 };
  order(dark, ["t", at(5, 3)]);
  dark.foes.push({ id: 901, foe: "hidden", wave: 1, hp: 50, max: 50, x: 4000, z: 3000, from: at(4, 3), to: at(4, 4), slow: 0, fly: false, hidden: true, seen: false, mendAt: 20 });
  dark.left[1] = 1; dark.wave = 1;
  const blind = tick(dark, 5);
  assert.ok(!blind.some((e) => e.type === "shot"));
  order(dark, ["p", at(3, 6)]);
  const seen = tick(dark, 5);
  assert.ok(seen.some((e) => e.type === "shot" && e.tower === "thrower"), "the Thrower shoots once the Prism shows it");
  // A Splitmaw leaves two Licklings where it fell.
  const split = createRun(9);
  split.wave = 9;
  split.foes.push({ id: 902, foe: "splitter", wave: 9, hp: 1, max: 50, x: 4000, z: 6000, from: at(4, 6), to: at(4, 7), slow: 0, fly: false, hidden: false, seen: false, mendAt: 20 });
  split.left[9] = 1;
  split.boltAt = 0;
  order(split, ["z", at(4, 6)]);
  assert.equal(split.foes.filter((f) => f.foe === "lickling").length, 2);
  assert.equal(split.left[9], 2);
});

test("the purse pays first and the bank after; a practice gate never touches the bank; the Chime lifts its neighbours", () => {
  const run = createRun(1, { bank: { fud: 30, fomo: 0, alpha: 6, kek: 0 } });
  order(run, ["t", at(2, 2)]);
  order(run, ["t", at(6, 2)]);
  assert.deepEqual(run.fromBank, { fud: 2, fomo: 0, alpha: 0, kek: 0 });
  order(run, ["p", at(2, 6)]);
  assert.deepEqual(run.fromBank, { fud: 3, fomo: 0, alpha: 6, kek: 0 });
  assert.equal(refusal(run, ["p", at(6, 6)]), "funds");
  const practice = createRun(1, { bank: { fud: 30, fomo: 30, alpha: 30, kek: 30 }, practice: true });
  assert.deepEqual(practice.bank, { fud: 0, fomo: 0, alpha: 0, kek: 0 });
  // A Chime has no shot of its own.
  const chimed = createRun(2, { bonus: { purse: { kek: 5 } } });
  order(chimed, ["t", at(2, 2)]);
  order(chimed, ["c", at(3, 2)]);
  assert.equal(TOWERS.chime.levels[0].every, 0);
  assert.equal(TOWERS.chime.levels[0].boost, 20);
  assert.ok(chimed.towers.get(at(3, 2)));
});

test("a recorded defence replays to the same result, and a forged record is refused", () => {
  const one = simulateSiege({ profile: "average", seed: 4242 });
  const text = encodeOrders(one.orders), again = replay(4242, parseOrders(text), one.setup);
  assert.equal(again.score, one.score);
  assert.equal(again.waves, one.waves);
  assert.deepEqual(again.fromBank, one.fromBank);
  // The same orders with a smaller bank cannot all be paid.
  assert.equal(replay(4242, parseOrders(text), { ...one.setup, bank: { fud: 0, fomo: 0, alpha: 0, kek: 0 } }), null);
  assert.equal(parseOrders("1k2.x"), null);
  assert.equal(replay(4242, [[5, "k", RIFT]], {}), null);
  assert.deepEqual(parseOrders(encodeOrders([[3, "k", 10], [3, "n"], [9, "z", 40]])), [[3, "k", 10], [3, "n"], [9, "z", 40]]);
});

test("measured: the maze builder holds without its bank, the average defender needs a day of it, a gate without a maze falls", () => {
  const sum = (profile, rounds = 3) => {
    let held = 0, bank = 0, minutes = 0;
    for (let i = 0; i < rounds; i++) {
      const one = simulateSiege({ profile, seed: 1000 + i * 7919, bonus: WEEK_BONUS, bank: DAY_BANK });
      if (one.held) held++;
      bank += Object.values(one.fromBank).reduce((n, v) => n + v, 0);
      minutes += (one.ticks * SIEGE.tickMs) / 60_000;
    }
    return { held, bank: bank / rounds, minutes: minutes / rounds };
  };
  const expert = sum("expert"), average = sum("average"), open = sum("open"), thrifty = sum("thrifty");
  assert.ok(expert.held >= 2 && expert.bank === 0, JSON.stringify(expert));
  assert.ok(average.held === 3 && average.bank > 100 && average.bank < 300, JSON.stringify(average));
  assert.ok(thrifty.held === 0, JSON.stringify(thrifty));
  assert.ok(open.held <= 1, JSON.stringify(open));
  assert.ok(expert.minutes > 10 && expert.minutes < 13, "about twelve minutes: " + expert.minutes);
});

test("the raid falls on Sunday at 20:00 in Prague, summer or winter, and its warning a day before", () => {
  const sunday = nextRaid(Date.parse("2026-11-20T12:00:00Z"));
  assert.equal(sunday.key, "2026-11-22");
  assert.equal(new Date(sunday.start).toISOString(), "2026-11-22T19:00:00.000Z");
  assert.equal(sunday.end - sunday.start, BATTLE.windowMs);
  assert.equal(sunday.start - sunday.warn, BATTLE.warnMs);
  assert.equal(new Date(nextRaid(Date.parse("2026-07-01T00:00:00Z")).start).toISOString(), "2026-07-05T18:00:00.000Z");
  // During the window the raid is still the coming one; once it closes, the next week's.
  assert.equal(nextRaid(sunday.start + 60_000).key, "2026-11-22");
  assert.equal(nextRaid(sunday.end).key, "2026-11-29");
  assert.equal(lastRaid(sunday.end).key, "2026-11-22");
  // Across the change to winter time the hour stays 20:00 local.
  assert.equal(new Date(lastRaid(Date.parse("2026-10-26T00:00:00Z")).start).toISOString(), "2026-10-25T19:00:00.000Z");
});

test("a raid pays the whole fund when the Portal holds and half when it falls; nothing is burned; an empty raid falls", () => {
  const credits = [], source = { live: false, credit: (p, amount, receipt) => { p.balance += amount; credits.push(receipt.id); } };
  const raid = nextRaid(Date.parse("2026-11-20T12:00:00Z"));
  const world = () => ({ players: { a: { id: "a", balance: 0 }, b: { id: "b", balance: 0 }, c: { id: "c", balance: 0 } }, receipts: [], defence: { fud: 60, fomo: 60, alpha: 30, kek: 30 } });
  const held = { finished: true, waves: 20, held: true, fromBank: { fud: 50, fomo: 0, alpha: 0, kek: 0 } };
  const w = world();
  w.battle = { fund: 56, defences: { [raid.key]: { a: held, b: { finished: true, waves: 9, held: false, fromBank: { fud: 0, fomo: 0, alpha: 0, kek: 0 } } } }, gifts: {}, works: { [raid.key]: worksOf(w.defence) }, done: {}, order: [], early: null, closedUntil: 0, dark: false };
  const r = settleRaid(w, raid, source, raid.end);
  assert.equal(r.holds, true, "one of two gates held: half is enough");
  assert.equal(r.paid + r.rolled, 56);
  assert.ok(w.players.a.balance > w.players.b.balance && w.players.b.balance >= 1);
  assert.deepEqual(credits.sort(), ["battle:" + raid.key + ":a", "battle:" + raid.key + ":b"]);
  assert.equal(w.receipts.length, 2);
  assert.equal(w.battle.dark, false);
  // The works stood: the war chest paid two levels of the Wall, three of the Watchtowers and three of the Shield.
  assert.deepEqual(r.works, { wall: 2, towers: 3, shield: 3 });
  assert.deepEqual(w.defence, { fud: 10, fomo: 0, alpha: 15, kek: 0 });
  // Settling twice pays nothing more.
  settleRaid(w, raid, source, raid.end + 1000);
  assert.equal(credits.length, 2);
  // A fallen Portal pays half and keeps the rest; the beacons go dark for a day.
  const f = world();
  f.battle = { fund: 40, defences: { [raid.key]: { a: { finished: true, waves: 12, held: false, fromBank: { fud: 0, fomo: 0, alpha: 0, kek: 0 } } } }, gifts: {}, works: {}, done: {}, order: [], early: null, closedUntil: 0, dark: false };
  const fell = settleRaid(f, raid, source, raid.end);
  assert.equal(fell.holds, false);
  assert.equal(fell.pot, 20);
  assert.equal(f.players.a.balance, 20);
  assert.equal(f.battle.fund, 20);
  assert.equal(f.battle.closedUntil, raid.end + BATTLE.darkMs);
  // Nobody at the gates: the Portal falls, nobody is paid, the whole fund waits.
  const e = world();
  e.battle = { fund: 30, defences: {}, gifts: {}, works: {}, done: {}, order: [], early: null, closedUntil: 0, dark: false };
  const empty = settleRaid(e, raid, source, raid.end);
  assert.equal(empty.holds, !BATTLE.undefendedFalls);
  assert.equal(e.battle.fund, 30);
  assert.equal(fundShareOf(80), 8);
  assert.equal(WORKS.shield.cost.kek, 10);
});

/** The local server with an explorer standing in the hall of the Great Portal. */
function world(t, start) {
  const previous = process.env.GOTCHIVERSE_LOCAL; process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => { if (previous === undefined) delete process.env.GOTCHIVERSE_LOCAL; else process.env.GOTCHIVERSE_LOCAL = previous; });
  const db = openDatabase(":memory:"); t.after(() => db.close());
  const clock = { tick: start };
  const store = createLayerStore(db, { now: () => clock.tick }), g = store.gotchiverse;
  const player = { name: "Ada", id: "ada" };
  db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(player.id, player.name, clock.tick);
  const scope = g.status(player).id;
  // The explorer stays where it last stood and keeps answering the presence check, however far the clock is moved.
  let here = null;
  const stand = (spot = here) => { here = spot; db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at")
    .run(scope, player.id, spot.x, spot.y ?? 15, spot.z, clock.tick); };
  const patch = (change) => {
    const w = JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
    change(w.players.ada, w);
    db.prepare("UPDATE gv.gv_local_state SET body=? WHERE id=1").run(JSON.stringify(w));
  };
  const read = () => JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
  return { clock, stand, patch, read, act: (action, payload = {}) => { stand(); return g.action(player, { action, payload, scope, requestId: randomUUID() }); }, state: () => { stand(); return g.state(player); } };
}
/** Plays one defence of a kind of defender on the seed and setup the server handed out, and finishes it. */
function defend(s, profile) {
  const round = s.state().battle.round;
  const one = simulateSiege({ profile, seed: round.seed, bonus: round.setup.bonus, bank: round.setup.bank });
  s.clock.tick += Math.ceil((one.ticks * SIEGE.tickMs) / 2) + 10;
  return { one, reply: s.act("battle-finish", { round: round.id, orders: encodeOrders(one.orders) }) };
}

test("through the server: the fund fills each day, the raid brought forward, a gate held, the payout and its receipt", (t) => {
  const s = world(t, Date.parse("2026-11-18T09:00:00Z"));
  s.stand({ x: 12.5, z: 1.5 });
  const first = s.state().battle;
  assert.equal(first.fund, 8, "a tenth of the 80 QGOLD of the day");
  assert.equal(first.phase, "calm");
  assert.equal(first.key, "2026-11-22");
  s.clock.tick += 24 * 3600_000;
  assert.equal(s.state().battle.fund, 16);
  assert.equal(s.read().days["2026-11-19"].defence, 8);
  // The gift and the defence are taken only in the hall of the Great Portal.
  s.patch((p, w) => { p.alchemica = { fud: 300, fomo: 200, alpha: 80, kek: 60 }; p.banked = { ...p.alchemica }; w.defence = { fud: 50, fomo: 60, alpha: 15, kek: 20 }; });
  assert.throws(() => s.act("battle-give", { kind: "kek", amount: 10 }), /hall of the Great Portal/);
  s.stand({ x: BANK.x, y: BANK.y, z: BANK.z });
  const gift = s.act("battle-give", { kind: "kek", amount: 10 });
  assert.equal(gift.battle.chest.kek, 30);
  assert.equal(gift.battle.mine.gifts.kek, 10);
  assert.equal(gift.alchemica.kek, 50);
  assert.throws(() => s.act("battle-start"), /has not come yet/);
  // A local world may call the raid at once.
  const summoned = s.act("battle-summon");
  assert.equal(summoned.battle.phase, "open");
  assert.equal(summoned.battle.early, true);
  const begun = s.act("battle-start");
  assert.deepEqual(begun.battle.works.levels, { wall: 2, towers: 3, shield: 3 });
  assert.equal(begun.battle.works.fixed, true);
  assert.throws(() => s.act("battle-start"), /already held a gate/);
  const { one, reply } = defend(s, "average");
  assert.equal(one.held, true);
  assert.match(reply.message, /^Your gate holds! .* The Portal holds! 1 of 1 gate stood\. The defence pays you 16 QGOLD\./);
  assert.equal(reply.balance, 16);
  const spent = Object.values(one.fromBank).reduce((n, v) => n + v, 0);
  assert.ok(spent > 0);
  assert.equal(reply.alchemica.fud, 300 - one.fromBank.fud);
  assert.ok(reply.receipts.some((r) => r.id === "battle:2026-11-22:ada" && r.amount === 16 && r.status === "confirmed locally"));
  assert.equal(reply.battle.last.holds, true);
  assert.equal(reply.battle.last.mine.qgold, 16);
  assert.equal(reply.battle.last.paid, 16);
  assert.equal(reply.battle.last.seen, false);
  // The gate is kept apart from the raid, so the stage can show it although the view moved on to the next week.
  assert.deepEqual(reply.battle.gate, { key: "2026-11-22", id: begun.battle.round.id, waves: 20, held: true, hearts: one.hearts, score: one.score });
  assert.deepEqual(reply.battle.works.rules.towers, { cost: { fud: 0, fomo: 20, alpha: 5, kek: 0 }, max: 5 });
  assert.equal(s.act("battle-seen", { key: "2026-11-22" }).battle.last.seen, true);
  // The raid of this week was fought: the next one is a week later, and the fund begins again.
  assert.equal(reply.battle.key, "2026-11-29");
  assert.equal(reply.battle.fund, 0);
  assert.deepEqual(s.read().defence, { fud: 0, fomo: 0, alpha: 0, kek: 0 });
});

test("through the server: the Sunday raid at its hour, a broken gate, and the wild beacons dark until Monday night", (t) => {
  const s = world(t, Date.parse("2026-11-22T18:00:00Z"));
  s.stand({ x: BANK.x, y: BANK.y, z: BANK.z });
  assert.equal(s.state().battle.phase, "warning");
  s.clock.tick = Date.parse("2026-11-22T19:02:00Z");
  assert.equal(s.state().battle.phase, "open");
  s.act("battle-start");
  const { one, reply } = defend(s, "thrifty");
  assert.equal(one.held, false);
  assert.match(reply.message, /^Your gate is broken after \d+ waves\./);
  // Nothing is settled until the window and its grace are over.
  assert.equal(reply.battle.last, null);
  s.clock.tick = Date.parse("2026-11-22T19:51:00Z");
  const after = s.state();
  assert.equal(after.battle.last.holds, false);
  assert.equal(after.battle.last.pot, 4, "half of the 8 QGOLD of one day");
  assert.equal(after.balance, 4);
  assert.equal(after.battle.fund, 4);
  assert.equal(after.battle.dark, Date.parse("2026-11-23T19:51:00Z"));
  // The beacons answer again once the day is over.
  s.clock.tick = Date.parse("2026-11-23T20:00:00Z");
  assert.equal(s.state().battle.dark, 0);
  assert.equal(raidFor(s.read(), s.clock.tick).key, "2026-11-29");
});

test("through the server: a practice gate in the Guild games pays nothing and never touches the bank", (t) => {
  const s = world(t, Date.parse("2026-11-18T09:00:00Z"));
  s.stand({ x: 12.5, z: 1.5 });
  s.patch((p) => { p.alchemica = { fud: 300, fomo: 200, alpha: 80, kek: 60 }; p.banked = { ...p.alchemica }; });
  const round = s.act("game-start", { game: "siege" }).games.round;
  assert.equal(round.game, "siege");
  // The expert needs no bank, so its record replays on a practice gate too.
  const one = simulateSiege({ profile: "expert", seed: round.seed, bonus: {}, bank: null });
  s.clock.tick += Math.ceil((one.ticks * SIEGE.tickMs) / 2) + 10;
  const done = s.act("game-finish", { round: round.id, moves: encodeOrders(one.orders) });
  assert.equal(done.games.last.game, "siege");
  assert.equal(done.games.last.waves, one.waves);
  assert.deepEqual(done.games.last.gained, { fud: 0, fomo: 0, alpha: 0, kek: 0 });
  assert.deepEqual(done.alchemica, { fud: 300, fomo: 200, alpha: 80, kek: 60 });
  assert.equal(done.games.list.find((g) => g.id === "siege").plays, 1);
});
