// Guild games: the engines of Alchemica Hop, Portal Watch, the Aarena Duel, Crystal Hunt and Portal Run on their own,
// then whole rounds played through the local server (start, replay, the satchel, the clock).
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { DAILY_FINDS } from "../server/layer/gotchiverse-finds.mjs";
import {
  HOP, HOP_AMOUNT, HOP_KINDS, HOP_POINTS, canHop, createCourse, createRun, encodeMoves, harmAt, lickCol, lickGlide, parseMoves, replay, resultOf, step,
} from "../server/layer/hop-game.mjs";
import {
  FOES, TOWERS, WATCH, WATCH_CHEST, WATCH_KINDS, WAVES, WAVE_PAY, canOrder, costOf, createField, createRun as createWatch, dawnBonus, encodeOrders, order,
  parseOrders, refundOf, replay as replayWatch, resultOf as watchResult, spotAt, step as watchStep, waveSchedule,
} from "../server/layer/watch-game.mjs";
import {
  BOON_IDS, CLASSES, DUEL, DUEL_PAY, KEY, MOVE, RIVALS, ROUND_PAY, SPELLS, botKeys, createRun as createDuel, encodeDuel, parseDuel, pick, replay as replayDuel,
  resultOf as duelResult, ringAt, rivalOf, statsOf, step as duelStep,
} from "../server/layer/duel-game.mjs";
import {
  HUNT, HUNT_POINTS, RELICS, VEINS, act as huntAct, around, canAct, createHunt, createQuarry, encodeHunt, faceOf, glowAt, parseHunt, replay as replayHunt, replayHunt as huntOf,
} from "../server/layer/hunt-game.mjs";
import {
  ACTIVE, CAGED, RUN, RUN_KINDS, RUN_POINTS, WARDEN_PAY, attackOf, canAct as canRun, createRun as createRift, createTrack, encodeRun, lickAt, parseRun, replay as replayRun,
  resultOf as runResult, step as runStep,
} from "../server/layer/run-game.mjs";
import { CLOCK_SLACK_MS, FREED_KEPT, GAMES, ROUND_LIFE_MS, SHARD_AMOUNT } from "../server/layer/gotchiverse-games.mjs";

const sum = (purse) => HOP_KINDS.reduce((n, kind) => n + purse[kind], 0);
const calm = (run, row, col, from, span) => { for (let t = from; t <= from + span; t++) if (harmAt(run.course, row, col, t)) return false; return true; };
/**
 * A patient gotchi: it keeps to the safe lane, waits for Lickquidators to pass and
 * steps aside when one walks at it. `until` stops it on a row (it then stands still).
 */
function careful(seed, until = Infinity) {
  const run = createRun(seed), moves = [], stay = HOP.moveTicks + 1;
  while (!run.over) {
    let move = null;
    if (run.row < until && run.tick - run.lastMove >= HOP.moveTicks) {
      const t = run.tick, lane = run.course.laneAt(run.row + 1);
      if (run.col !== lane) {
        const dir = lane < run.col ? "l" : "r";
        if (calm(run, run.row, run.col + (dir === "l" ? -1 : 1), t, stay) || t - run.lastMove > 30) move = dir;
      } else if (calm(run, run.row + 1, run.col, t, stay)) move = "f";
      if (!move && !calm(run, run.row, run.col, t, stay)) move = ["l", "r"].find((dir) => canHop(run, dir) && calm(run, run.row, run.col + (dir === "l" ? -1 : 1), t, stay)) ?? null;
    }
    if (move) moves.push([run.tick, move]);
    step(run, move);
  }
  return { run, moves, result: resultOf(run) };
}

test("a field is a pure function of its seed: gates, a breather at the start and a lane free of thorns", () => {
  for (const seed of [1, 0x51a7e, 0xfeedbeef]) {
    const a = createCourse(seed), b = createCourse(seed), kinds = {};
    for (let n = 0; n < 400; n++) {
      const row = a.row(n);
      assert.deepEqual(row, b.row(n));
      kinds[row.kind] = (kinds[row.kind] ?? 0) + 1;
      assert.ok(Math.abs(a.laneAt(n + 1) - a.laneAt(n)) <= 1 && a.laneAt(n) >= 0 && a.laneAt(n) < HOP.cols);
      assert.equal((row.thorns >> a.laneAt(n)) & 1, 0, "the lane is free on row " + n);
      assert.equal((row.thorns >> a.laneAt(n + 1)) & 1, 0, "and so is the column it turns to");
      if (n > 0 && n % HOP.gateEvery === 0) assert.deepEqual([row.kind, row.thorns, row.licks.length, row.shards.filter(Boolean).length], ["gate", 0, 0, 0]);
      if (n < 5 || n % HOP.gateEvery === 1) assert.ok(row.thorns === 0 && row.licks.length === 0, "row " + n + " is a breather");
      for (let c = 0; c < HOP.cols; c++) if ((row.thorns >> c) & 1) assert.equal(row.shards[c], null, "no shard lies under a thorn");
      for (const lick of row.licks) for (const tick of [0, 5, 77, 1799]) {
        assert.ok(lickCol(lick, tick) >= 0 && lickCol(lick, tick) < HOP.cols);
        assert.ok(Math.abs(lickGlide(lick, tick) - lickCol(lick, tick)) <= 0.5 + 1e-9, "the drawn Lickquidator stands on its cell");
      }
    }
    assert.ok(kinds.thorn > 100 && kinds.prowl > 60 && kinds.calm > 40, "all kinds of row occur: " + JSON.stringify(kinds));
    assert.notDeepEqual(a.row(7), createCourse(seed + 1).row(7));
  }
});

test("a patient gotchi lasts until dawn on every field, and its replay gives the same result", () => {
  let rows = 0;
  for (let i = 1; i <= 40; i++) {
    const seed = Math.imul(i, 7919) >>> 0, { run, moves, result } = careful(seed);
    assert.equal(result.cause, "dawn", "seed " + seed + " ended by " + result.cause + " on row " + result.rows);
    assert.equal(result.ticks, HOP.maxTicks);
    assert.ok(result.rows >= 60 && result.hearts >= 1);
    assert.deepEqual(result.lost, { fud: 0, fomo: 0, alpha: 0, kek: 0 }, "dawn takes nothing");
    assert.equal(sum(result.kept), sum(run.safe) + sum(run.carried));
    assert.equal(result.score, result.rows + HOP_KINDS.reduce((n, kind) => n + result.kept[kind] * HOP_POINTS[kind], 0));
    assert.deepEqual(parseMoves(encodeMoves(moves)), moves);
    assert.deepEqual(replay(seed, moves), result);
    rows += result.rows;
  }
  assert.ok(rows / 40 > 100, "a patient gotchi travels far: " + rows / 40);
});

test("the tide takes a gotchi that stands still, and half of what it carries past the last gate", () => {
  const still = replay(77, []);
  assert.deepEqual([still.cause, still.rows, sum(still.kept)], ["tide", 0, 0]);
  assert.ok(still.ticks > 150 && still.ticks < 400, "the tide needs a while to reach the start: " + still.ticks);
  let seen = 0;
  for (let i = 1; seen < 5 && i < 200; i++) {
    // Hop past the first gate, gather a little more, then stand still.
    const { run, result } = careful(i * 31, HOP.gateEvery + 12);
    if (result.cause !== "tide" || sum(run.safe) === 0 || sum(run.carried) < 2) continue;
    seen++;
    assert.equal(result.gates, 1);
    for (const kind of HOP_KINDS) {
      assert.equal(result.lost[kind], Math.floor(run.carried[kind] / 2));
      assert.equal(result.kept[kind], run.safe[kind] + run.carried[kind] - result.lost[kind]);
    }
  }
  assert.equal(seen, 5);
});

test("a replay refuses hops that cannot have been made", () => {
  assert.ok(replay(5, [[0, "f"], [HOP.moveTicks, "f"]]));
  assert.equal(replay(5, [[0, "f"], [HOP.moveTicks - 1, "f"]]), null, "sooner than the pause between hops");
  assert.equal(replay(5, [[0, "l"], [3, "l"], [6, "l"], [9, "l"]]), null, "into the wall");
  assert.equal(replay(5, [[10, "f"], [4, "f"]]), null, "out of order");
  assert.equal(replay(5, [[HOP.maxTicks + 5, "f"]]), null, "after the end");
  for (const text of [null, 12, "f", "3x", "3f 4f", "-1f", "99999f", "3f".repeat(7000)]) assert.equal(parseMoves(text), null, String(text).slice(0, 12));
  assert.deepEqual(parseMoves(""), []);
  assert.deepEqual(parseMoves("0f3l12r"), [[0, "f"], [3, "l"], [15, "r"]]);
});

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
    const stand = () => db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at")
      .run(scope, player.id, 12, 15, 1, clock.tick);
    return {
      player, scope,
      state: () => g.state(player),
      // The explorer stays in the world while the game is open, so the presence is fresh at every action.
      act: (action, payload = {}, id = randomUUID()) => { stand(); return g.action(player, { action, payload, scope, requestId: id }); },
    };
  };
  const patch = (id, change) => {
    const w = JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
    change(w.players[id], w);
    db.prepare("UPDATE gv.gv_local_state SET body=? WHERE id=1").run(JSON.stringify(w));
  };
  const read = () => JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
  return { clock, join, patch, read };
}
/** Starts a round and plays it with the patient gotchi; the clock is moved past the round's length. */
function play(world, who, until) {
  const round = who.act("game-start", { game: "hop" }).games.round;
  const { moves, result } = careful(round.seed, until);
  world.clock.tick += result.ticks * HOP.tickMs + 2000;
  return { round, moves: encodeMoves(moves), result };
}

test("a round is started, replayed by the server and booked once into the satchel", (t) => {
  const w = world(t), ada = w.join("Ada");
  const before = ada.state();
  assert.deepEqual(before.games.list.map((g) => [g.id, g.name, g.best, g.far, g.plays]), [["hop", "Alchemica Hop", 0, 0, 0], ["watch", "Portal Watch", 0, 0, 0], ["duel", "Aarena Duel", 0, 0, 0], ["hunt", "Crystal Hunt", 0, 0, 0], ["run", "Portal Run", 0, 0, 0], ["siege", "Gate Siege", 0, 0, 0]]);
  assert.equal(before.games.round, null);
  assert.equal(before.games.satchel.left, before.games.satchel.cap);
  assert.throws(() => ada.act("game-start", { game: "chess" }), /No such game/);
  const { round, moves, result } = play(w, ada);
  assert.equal(ada.state().games.round.id, round.id, "the open round is offered again after a reload");
  const ticket = randomUUID(), done = ada.act("game-finish", { round: round.id, moves }, ticket);
  const last = done.games.last, paid = sum(result.kept);
  assert.ok(paid > 10, "a patient round brings shards home: " + paid);
  assert.deepEqual([last.round, last.cause, last.rows, last.score, last.unpaid, last.record], [round.id, "dawn", result.rows, result.score, 0, true]);
  assert.deepEqual(last.kept, result.kept);
  for (const kind of HOP_KINDS) {
    assert.equal(last.gained[kind], result.kept[kind] * HOP_AMOUNT[kind]);
    assert.equal(done.alchemica[kind], before.alchemica[kind] + last.gained[kind]);
  }
  assert.match(done.message, /^Alchemica Hop: \+\d+ FUD/);
  assert.equal(done.games.round, null);
  assert.equal(done.games.satchel.used, paid, "every shard brought home takes one place in today's satchel");
  assert.deepEqual([done.games.list[0].best, done.games.list[0].far, done.games.list[0].plays], [result.score, result.rows, 1]);
  assert.deepEqual([done.games.list[1].best, done.games.list[1].plays], [0, 0], "the other game keeps its own record");
  assert.equal(done.balance, before.balance, "no QGOLD moves in a game");
  assert.equal(w.read().treasury ?? 0, 0);
  // A lost reply is asked again with the same receipt: nothing is booked twice.
  const again = ada.act("game-finish", { round: round.id, moves }, ticket);
  assert.deepEqual(again.alchemica, done.alchemica);
  assert.equal(again.games.satchel.used, paid);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves }), /already settled/);
});

test("the server refuses a round that is too fast, foreign, tampered with or faded", (t) => {
  const w = world(t), ada = w.join("Ada");
  const round = ada.act("game-start", { game: "hop" }).games.round, { moves, result } = careful(round.seed), text = encodeMoves(moves);
  w.clock.tick += result.ticks * HOP.tickMs - CLOCK_SLACK_MS - 1000;
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: text }), /sooner than its clock allows/);
  w.clock.tick += 3000;
  assert.throws(() => ada.act("game-finish", { round: "1-nope", moves: text }), /already settled/);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: "0l3l6l9l" }), /does not match its field/);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: [[0, "f"]] }), /cannot be read/);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: text + "5000f" }), /does not match its field/);
  assert.equal(sum(ada.state().alchemica), 0, "a refused round books nothing");
  // A fresh start replaces the open round; the old one can no longer be brought home.
  const next = ada.act("game-start", { game: "hop" }).games.round;
  assert.notEqual(next.id, round.id);
  assert.notEqual(next.seed, round.seed);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: text }), /already settled/);
  w.clock.tick += ROUND_LIFE_MS + 1000;
  assert.equal(ada.state().games.round, null, "a faded round is no longer offered");
  assert.throws(() => ada.act("game-finish", { round: next.id, moves: encodeMoves(careful(next.seed).moves) }), /faded/);
});

test("a full satchel takes only what it has room for, the most precious shards first", (t) => {
  const w = world(t), ada = w.join("Ada");
  const first = play(w, ada);
  ada.act("game-finish", { round: first.round.id, moves: first.moves });
  const cap = ada.state().games.satchel.cap;
  assert.equal(cap, DAILY_FINDS[1]);
  w.patch("ada", (p) => { p.finds.count = cap - 3; });
  const held = ada.state().alchemica, second = play(w, ada);
  assert.ok(sum(second.result.kept) > 3);
  const done = ada.act("game-finish", { round: second.round.id, moves: second.moves }), last = done.games.last;
  assert.equal(last.unpaid, sum(second.result.kept) - 3);
  assert.deepEqual(done.games.satchel, { cap, used: cap, left: 0 });
  let room = 3;
  for (const kind of ["kek", "alpha", "fomo", "fud"]) {
    const taken = Math.min(room, second.result.kept[kind]);
    room -= taken;
    assert.equal(done.alchemica[kind] - held[kind], taken * HOP_AMOUNT[kind], kind);
  }
  // With no room at all the round still counts for the score, but books nothing.
  const third = play(w, ada), full = ada.act("game-finish", { round: third.round.id, moves: third.moves });
  assert.deepEqual(full.alchemica, done.alchemica);
  assert.equal(full.games.last.unpaid, sum(third.result.kept));
  assert.match(full.message, /satchel hums/);
  assert.equal(full.games.list[0].plays, 3);
  // The satchel empties with the new day.
  w.clock.tick += 24 * 3600_000;
  assert.equal(ada.state().games.satchel.left, cap);
});

test("a gotchi caught past a gate keeps the safe shards and half of the rest", (t) => {
  const w = world(t), ada = w.join("Ada");
  for (let i = 0; i < 12; i++) {
    const round = play(w, ada, HOP.gateEvery + 12);
    const done = ada.act("game-finish", { round: round.round.id, moves: round.moves }), last = done.games.last;
    assert.deepEqual([last.cause, last.gates], ["tide", 1]);
    assert.deepEqual(last.kept, round.result.kept);
    assert.deepEqual(last.lost, round.result.lost);
    if (sum(last.lost) > 0) return;
  }
  assert.fail("no round lost a shard to the tide");
});

// ---- Portal Watch --------------------------------------------------------------

const cover = (field, cell, reach) => {
  const at = [(cell % WATCH.cols) * 1000, Math.floor(cell / WATCH.cols) * 1000];
  let n = 0;
  for (let pos = 0; pos <= field.end; pos += 250) { const s = spotAt(field, pos); if ((s[0] - at[0]) ** 2 + (s[1] - at[1]) ** 2 <= reach * reach) n++; }
  return n;
};
/**
 * A watchful gotchi: it raises towers where they see most of the lane, upgrades the best placed
 * first, calls every wave at once and hurls its bolt at the thickest knot of Lickquidators.
 * `style` weakens it: {towers: most it raises, upgrade: false, bolt: false, call: false}.
 */
function watchful(seed, style = {}) {
  const run = createWatch(seed), orders = [], field = run.field;
  const free = [...Array(WATCH.cols * WATCH.rows).keys()].filter((cell) => field.index[cell] < 0);
  const rank = (type) => free.map((cell) => [cover(field, cell, TOWERS[type].levels[0].reach), cell]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const spots = { thrower: rank("thrower"), burner: rank("burner") };
  const give = (command) => { const done = order(run, command); if (done) orders.push([run.tick, ...command]); return !!done; };
  while (!run.over) {
    if (run.tick % 4 === 0) {
      for (let spent = true; spent;) {
        spent = false;
        const towers = [...run.towers.values()], throwers = towers.filter((tower) => tower.type === "thrower").length;
        let saving = false;
        if (style.upgrade !== false && towers.length >= 3) {
          const ranked = towers.filter((tower) => tower.level < WATCH.topLevel).sort((a, b) => cover(field, b.cell, 2200) - cover(field, a.cell, 2200));
          spent = ranked.some((tower) => give(["u", tower.cell]));
          // When only FUD or FOMO is short for an upgrade, a wise watch saves up instead of raising one more tower.
          if (!spent && towers.length >= 6) saving = ranked.some((tower) => { const cost = TOWERS[tower.type].levels[tower.level].cost; return run.chest.alpha >= (cost.alpha ?? 0) && run.chest.kek >= (cost.kek ?? 0); });
        }
        if (spent || saving || towers.length >= (style.towers ?? 16)) continue;
        const type = (towers.length - throwers) * 2 < throwers ? "burner" : "thrower", spot = spots[type].find(([, cell]) => !run.towers.has(cell));
        spent = give([type === "thrower" ? "t" : "b", spot[1]]) || (type === "thrower" && throwers >= 2 && give(["b", spots.burner.find(([, cell]) => !run.towers.has(cell))[1]]));
      }
      if (style.call !== false && run.resting) give(["n"]);
    }
    if (style.bolt !== false && run.foes.length && run.tick >= run.boltAt + 2) {
      let best = -1, most = 0;
      for (const foe of run.foes) {
        const at = spotAt(field, foe.pos);
        let near = 0;
        for (const other of run.foes) { const o = spotAt(field, other.pos); if ((o[0] - at[0]) ** 2 + (o[1] - at[1]) ** 2 <= WATCH.boltReach ** 2) near += 1 + other.pos / field.end; }
        if (near > most) { most = near; best = Math.round(foe.pos / 250); }
      }
      give(["z", best]);
    }
    watchStep(run);
  }
  return { run, orders, result: watchResult(run) };
}
const paid = (waves) => WAVE_PAY.slice(0, waves).reduce((all, pay) => { for (const kind of WATCH_KINDS) all[kind] += pay[kind] ?? 0; return all; }, { fud: 0, fomo: 0, alpha: 0, kek: 0 });

test("the ground of a watch is a pure function of its seed: one unbroken lane from the top row to the Portal", () => {
  const lengths = new Set();
  for (let i = 1; i <= 60; i++) {
    const seed = Math.imul(i, 7919) >>> 0, field = createField(seed), lane = field.lane, seen = new Set();
    assert.deepEqual(createField(seed).lane, lane);
    assert.equal(lane[0][1], 0, "the rift lies in the top row");
    assert.equal(lane[lane.length - 1][1], WATCH.rows - 1, "the Portal stands in the last row");
    assert.equal(field.end, (lane.length - 1) * 1000);
    lane.forEach(([col, row], n) => {
      assert.ok(col >= 0 && col < WATCH.cols && row >= 0 && row < WATCH.rows);
      assert.ok(!seen.has(row * WATCH.cols + col), "the lane never crosses itself");
      seen.add(row * WATCH.cols + col);
      assert.equal(field.index[row * WATCH.cols + col], n);
      if (n) assert.equal(Math.abs(col - lane[n - 1][0]) + Math.abs(row - lane[n - 1][1]), 1, "every step goes to a neighbour");
    });
    assert.equal([...field.index].filter((n) => n >= 0).length, lane.length);
    assert.ok(lane.length >= 22 && lane.length <= 34, "a lane of " + lane.length + " cells");
    assert.ok(WATCH.cols * WATCH.rows - lane.length >= 36, "plenty of ground is left for towers");
    lengths.add(lane.length);
    assert.deepEqual(spotAt(field, 0), [lane[0][0] * 1000, 0]);
    assert.deepEqual(spotAt(field, field.end), [lane[lane.length - 1][0] * 1000, (WATCH.rows - 1) * 1000]);
  }
  assert.ok(lengths.size >= 5, "seeds give different lanes");
  assert.equal(WAVES.length, WATCH.waves);
  assert.equal(WAVE_PAY.length, WATCH.waves);
  assert.deepEqual(waveSchedule(1).map(([, foe]) => foe), Array(6).fill("lick"));
  assert.equal(waveSchedule(WATCH.waves).filter(([, foe]) => foe === "king").length, 1, "the King walks in the last wave only");
  for (let wave = 1; wave < WATCH.waves; wave++) assert.ok(!waveSchedule(wave).some(([, foe]) => foe === "king"));
});

test("an unwatched Portal falls in the second wave, and the Lickquidators take half of the pay", () => {
  const idle = replayWatch(99, []);
  assert.deepEqual([idle.cause, idle.waves, idle.hearts, idle.kills], ["fallen", 1, 0, 0]);
  // The first wave waits for its call, the second comes after its rest: the night is not over in a blink.
  assert.ok(idle.ticks > WATCH.firstTicks + WATCH.restTicks, String(idle.ticks));
  assert.deepEqual(idle.lost, { fud: 1, fomo: 0, alpha: 0, kek: 0 });
  assert.deepEqual(idle.kept, { fud: 1, fomo: 0, alpha: 0, kek: 0 });
  // Bolts alone, or three towers and nothing more, do not hold the night either.
  for (const [style, most] of [[{ towers: 0 }, 7], [{ towers: 3, upgrade: false }, 8]]) {
    const { result } = watchful(4242, style);
    assert.equal(result.cause, "fallen");
    assert.ok(result.waves >= 3 && result.waves <= most, JSON.stringify(style) + " held " + result.waves);
    for (const kind of WATCH_KINDS) assert.equal(result.kept[kind] + result.lost[kind], paid(result.waves)[kind]);
  }
});

test("a watchful gotchi holds all ten waves on every lane, and its replay gives the same result", () => {
  let hearts = 0;
  for (let i = 1; i <= 16; i++) {
    const seed = Math.imul(i, 7919) >>> 0, { run, orders, result } = watchful(seed);
    assert.equal(result.cause, "dawn", "seed " + seed + " fell in wave " + (result.waves + 1));
    assert.equal(result.waves, WATCH.waves);
    assert.ok(result.hearts >= 6, "hearts left: " + result.hearts);
    const pay = paid(WATCH.waves);
    pay.kek += dawnBonus(result.hearts);
    assert.deepEqual(result.kept, pay);
    assert.deepEqual(result.lost, { fud: 0, fomo: 0, alpha: 0, kek: 0 });
    assert.equal(result.kills, WAVES.flat().reduce((n, [, count]) => n + count, 0), "every Lickquidator was banished");
    for (const kind of WATCH_KINDS) assert.ok(run.chest[kind] >= 0, "the chest never runs into debt");
    assert.deepEqual(parseOrders(encodeOrders(orders)), orders);
    assert.deepEqual(replayWatch(seed, orders), result);
    hearts += result.hearts;
  }
  assert.ok(hearts / 16 >= 8, "mean hearts " + hearts / 16);
  // Without the bolt and without upgrades the same builder is overrun: the hand and the upgrades both matter.
  assert.equal(watchful(7919, { bolt: false, upgrade: false }).result.cause, "fallen");
  assert.deepEqual([dawnBonus(10), dawnBonus(9), dawnBonus(6), dawnBonus(5)], [2, 1, 1, 0]);
});

test("the chest pays for towers, gives half back for a dismissed one and refuses what cannot be", () => {
  const run = createWatch(31337), field = run.field, ground = [...Array(WATCH.cols * WATCH.rows).keys()].filter((cell) => field.index[cell] < 0);
  const lane = field.lane[3][1] * WATCH.cols + field.lane[3][0], [a, b, c] = ground;
  assert.deepEqual(run.chest, WATCH_CHEST);
  assert.ok(!canOrder(run, ["t", lane]), "no tower stands on the lane");
  assert.ok(!canOrder(run, ["t", -1]) && !canOrder(run, ["t", 70]) && !canOrder(run, ["t", 1.5]) && !canOrder(run, ["x", a]) && !canOrder(run, null));
  assert.ok(!canOrder(run, ["u", a]) && !canOrder(run, ["s", a]), "nothing stands there yet");
  assert.deepEqual(costOf(run, ["t", a]), { fud: 12 });
  assert.ok(order(run, ["t", a]));
  assert.ok(!canOrder(run, ["t", a]) && !canOrder(run, ["b", a]), "the cell is taken");
  assert.ok(order(run, ["t", b]));
  assert.equal(order(run, ["t", c]), null, "the chest holds no FUD for a third thrower");
  assert.ok(order(run, ["b", c]));
  assert.deepEqual(run.chest, { fud: 0, fomo: 0, alpha: 4, kek: 0 });
  assert.equal(order(run, ["u", a]), null, "an upgrade needs FUD as well as ALPHA");
  run.chest.fud = 100; run.chest.alpha = 30;
  assert.ok(order(run, ["u", a]));
  assert.equal(order(run, ["u", a]), null, "the top level needs KEK");
  run.chest.kek = 2;
  assert.deepEqual(costOf(run, ["u", a]), { fud: 24, alpha: 8, kek: 2 });
  assert.ok(order(run, ["u", a]));
  assert.equal(run.towers.get(a).level, WATCH.topLevel);
  assert.equal(costOf(run, ["u", a]), null);
  assert.ok(!canOrder(run, ["u", a]), "a tower is upgraded twice at most");
  assert.deepEqual(run.towers.get(a).spent, { fud: 52, fomo: 0, alpha: 12, kek: 2 });
  const before = { ...run.chest };
  assert.deepEqual(refundOf(run.towers.get(a)), { fud: 26, fomo: 0, alpha: 6, kek: 1 });
  assert.ok(order(run, ["s", a]));
  assert.deepEqual(run.chest, { fud: before.fud + 26, fomo: before.fomo, alpha: before.alpha + 6, kek: before.kek + 1 });
  assert.ok(!run.towers.has(a) && canOrder(run, ["t", a]));
  // The bolt recharges, and a wave is called only while the watch rests.
  assert.ok(order(run, ["z", 0]));
  assert.equal(order(run, ["z", 4]), null, "the bolt is still recharging");
  assert.ok(!canOrder(run, ["z", (field.lane.length - 1) * 4 + 1]), "beyond the Portal");
  assert.ok(order(run, ["n"]));
  watchStep(run);
  assert.equal(order(run, ["n"]), null, "a wave is already on the lane");
  for (const level of Object.values(TOWERS).flatMap((tower) => tower.levels)) assert.ok(level.damage > 0 && level.every > 0 && level.reach >= 1500);
  for (const foe of Object.values(FOES)) assert.ok(foe.hp > 0 && foe.pace > 0 && foe.bite >= 1);
});

test("a replay refuses orders that cannot have been given", () => {
  const field = createField(5), ground = [...Array(70).keys()].filter((cell) => field.index[cell] < 0), lane = field.lane[2][1] * 7 + field.lane[2][0];
  assert.ok(replayWatch(5, [[0, "t", ground[0]], [0, "t", ground[1]], [3, "n"]]));
  assert.equal(replayWatch(5, [[0, "t", lane]]), null, "on the lane");
  assert.equal(replayWatch(5, [[0, "t", ground[0]], [0, "t", ground[0]]]), null, "twice on one cell");
  assert.equal(replayWatch(5, [[0, "t", ground[0]], [0, "t", ground[1]], [0, "t", ground[2]]]), null, "more than the chest holds");
  assert.equal(replayWatch(5, [[0, "z", 3], [WATCH.boltTicks - 1, "z", 3]]), null, "a bolt before it recharged");
  assert.ok(replayWatch(5, [[0, "z", 3], [WATCH.boltTicks, "z", 3]]));
  assert.equal(replayWatch(5, [[0, "n"], [1, "n"]]), null, "a call while a wave is on the lane");
  assert.equal(replayWatch(5, [[9, "n"], [4, "t", ground[0]]]), null, "out of order");
  assert.equal(replayWatch(5, [[90_000, "n"]]), null, "after the end");
  for (const text of [null, 7, "t", "3x9", "3t", "3t9 4n", "-1n", "3t9..4n", "999999n", "3t9999", "1n.".repeat(12_000)]) assert.equal(parseOrders(text), null, String(text).slice(0, 12));
  assert.deepEqual(parseOrders(""), []);
  assert.deepEqual(parseOrders("12t23.0b30.5n.40z57"), [[12, "t", 23], [12, "b", 30], [17, "n"], [57, "z", 57]]);
  assert.equal(encodeOrders([[12, "t", 23], [12, "b", 30], [17, "n"], [57, "z", 57]]), "12t23.0b30.5n.40z57");
});

/** Starts a watch and plays it with the watchful gotchi; the clock is moved by `pace` of the round's length. */
function watch(world, who, style, pace = 1) {
  const round = who.act("game-start", { game: "watch" }).games.round;
  const { orders, result } = watchful(round.seed, style);
  world.clock.tick += Math.ceil((result.ticks * WATCH.tickMs) / pace) + 2000;
  return { round, moves: encodeOrders(orders), result };
}

test("a watch is replayed by the server and its pay is booked once; the wallet is never charged", (t) => {
  const w = world(t), ada = w.join("Ada");
  w.patch("ada", (p) => { p.alchemica = { fud: 5, fomo: 4, alpha: 3, kek: 2 }; });
  const before = ada.state();
  assert.deepEqual(GAMES.map((game) => game.id), ["hop", "watch", "duel", "hunt", "run", "siege"]);
  const { round, moves, result } = watch(w, ada);
  assert.equal(round.game, "watch");
  assert.deepEqual(ada.state().alchemica, before.alchemica, "towers are paid from the chest of the round, not from the wallet");
  const ticket = randomUUID(), done = ada.act("game-finish", { round: round.id, moves }, ticket), last = done.games.last, shards = sum(result.kept);
  assert.deepEqual([last.game, last.round, last.cause, last.waves, last.hearts, last.score, last.unpaid, last.record], ["watch", round.id, "dawn", 10, result.hearts, result.score, 0, true]);
  assert.deepEqual(last.kept, result.kept);
  for (const kind of WATCH_KINDS) {
    assert.equal(last.gained[kind], result.kept[kind] * SHARD_AMOUNT[kind]);
    assert.equal(done.alchemica[kind], before.alchemica[kind] + last.gained[kind]);
  }
  assert.match(done.message, /^Portal Watch: \+\d+ FUD, \+\d+ FOMO, \+\d+ ALPHA, \+\d+ KEK\.$/);
  assert.equal(done.games.satchel.used, shards, "every shard of the pay takes one place in today's satchel");
  assert.deepEqual([done.games.list[1].best, done.games.list[1].far, done.games.list[1].plays], [result.score, 10, 1]);
  assert.deepEqual([done.games.list[0].best, done.games.list[0].plays], [0, 0]);
  assert.equal(done.balance, before.balance, "no QGOLD moves in a game");
  assert.equal(w.read().treasury ?? 0, 0);
  const again = ada.act("game-finish", { round: round.id, moves }, ticket);
  assert.deepEqual(again.alchemica, done.alchemica);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves }), /already settled/);
  // A fallen Portal pays half, and the record of the better night stays.
  const weak = watch(w, ada, { towers: 3, upgrade: false, bolt: false });
  const fallen = ada.act("game-finish", { round: weak.round.id, moves: weak.moves });
  assert.deepEqual([fallen.games.last.cause, fallen.games.last.record], ["fallen", false]);
  assert.ok(sum(fallen.games.last.lost) > 0);
  assert.equal(fallen.games.satchel.used, shards + sum(weak.result.kept));
  assert.deepEqual([fallen.games.list[1].best, fallen.games.list[1].far, fallen.games.list[1].plays], [result.score, 10, 2]);
});

test("a watch may be played at double pace but no faster, and a foreign record is refused", (t) => {
  const w = world(t), ada = w.join("Ada");
  // At double pace the night takes half its ticks: the server allows that.
  const fast = watch(w, ada, {}, 2);
  assert.equal(ada.act("game-finish", { round: fast.round.id, moves: fast.moves }).games.last.cause, "dawn");
  const round = ada.act("game-start", { game: "watch" }).games.round, { orders, result } = watchful(round.seed), text = encodeOrders(orders);
  w.clock.tick += Math.floor((result.ticks * WATCH.tickMs) / 2) - CLOCK_SLACK_MS - 1000;
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: text }), /sooner than its clock allows/);
  w.clock.tick += 3000;
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: "0f3f" }), /cannot be read/);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: encodeOrders(watchful(round.seed + 1).orders) }), /does not match its field/);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: text + ".9n" }), /does not match its field/);
  // A watch stays open longer than a hop: forty minutes.
  w.clock.tick += ROUND_LIFE_MS + 60_000;
  assert.equal(ada.state().games.round.id, round.id);
  assert.equal(ada.act("game-finish", { round: round.id, moves: text }).games.last.cause, "dawn");
  const late = ada.act("game-start", { game: "watch" }).games.round;
  w.clock.tick += 41 * 60_000;
  assert.equal(ada.state().games.round, null);
  assert.throws(() => ada.act("game-finish", { round: late.id, moves: encodeOrders(watchful(late.seed).orders) }), /faded/);
});

// ---- Aarena Duel

const KITS = [["ninja", "shuriken"], ["ninja", "smoke"], ["mage", "bolt"], ["mage", "hex"]];
/** A gotchi piloted by the mind of a rival of that rank: the stand-in for a player of that skill. */
const mind = (rank) => (run) => botKeys(run, 0, RIVALS[rank - 1].skill);
const never = () => 0;
/** Fights a whole duel with a scripted pilot and writes down every change of its keys, as the browser does. */
function fight(seed, setup, pilot, boon = seed % 3) {
  const run = createDuel(seed, setup), entries = [], seen = [];
  let last = 0;
  while (!run.over) {
    if (run.phase === "break") { entries.push([run.tick, "u", boon]); pick(run, boon); continue; }
    const keys = pilot(run);
    if (keys !== last) { entries.push([run.tick, "i", keys]); last = keys; }
    seen.push(...duelStep(run, keys));
  }
  return { run, entries, seen, result: duelResult(run), text: encodeDuel(setup, entries) };
}
/** Two gotchis past the count, set face to face at a distance, both with keys of the test's choosing. */
function yard(apart, setup = { cls: "ninja", spell: "shuriken", rival: 2 }) {
  const run = createDuel(9, setup), [a, b] = run.fighters, seen = [];
  while (run.freeze) duelStep(run, 0, 0);
  a.x = -apart / 2; b.x = apart / 2;
  /** Runs ticks; `mine` and `theirs` give the keys of a tick counted from this call. */
  const go = (ticks, mine = never, theirs = never) => { const out = []; for (let n = 0; n < ticks; n++) out.push(...duelStep(run, mine(n), theirs(n))); seen.push(...out); return out; };
  const types = (events, who) => events.filter((e) => who === undefined || e.who === who).map((e) => e.type);
  return { run, a, b, go, types, seen };
}
const tap = (bit, at = 0) => (n) => (n === at ? bit : 0);
const hold = (bit, from = 0, to = Infinity) => (n) => (n >= from && n < to ? bit : 0);

test("a strike lands after its wind, a raised guard stops it and the guard's answer is sure", () => {
  const open = yard(1400), hit = open.go(MOVE.strikeWind + 1, tap(KEY.strike));
  assert.deepEqual(hit.filter((e) => e.type === "hit"), [{ type: "hit", who: 1, by: "strike", harm: MOVE.strikeHarm + CLASSES.ninja.edge }]);
  assert.equal(open.b.hp, DUEL.hp - 9);
  assert.equal(open.b.state, "stun");
  assert.equal(yard(1400).go(MOVE.strikeWind, tap(KEY.strike)).length, 1, "nothing lands before the wind is over: only the wind is seen");
  assert.deepEqual(yard(2600).types(yard(2600).go(MOVE.strikeWind + 1, tap(KEY.strike))), ["wind", "miss"], "out of reach it cuts the air");

  const shut = yard(1400), spirit = shut.b.ap, blocked = shut.go(MOVE.strikeWind + 1, tap(KEY.strike), hold(KEY.block));
  assert.deepEqual(shut.types(blocked), ["wind", "blocked"]);
  assert.equal(shut.b.hp, DUEL.hp);
  assert.equal(shut.b.ap, spirit + statsOf("mage").blockGain + statsOf("mage").apTick * (MOVE.strikeWind + 1), "a guard that holds returns spirit");
  assert.deepEqual([shut.a.state, shut.a.until - shut.run.tick], ["recover", MOVE.strikeRecoil - 1]);
  // The blocked gotchi recoils longer than a strike takes: the answer lands even though it guards at once.
  const answer = shut.go(MOVE.strikeWind + 1, hold(KEY.block), tap(KEY.strike));
  assert.deepEqual(answer.filter((e) => e.type === "hit").map((e) => [e.who, e.by, e.harm]), [[0, "strike", MOVE.strikeHarm + CLASSES.mage.edge]]);
});

test("a guard raised at the last moment turns the blow; one raised again and again does not", () => {
  const sharp = yard(1400), spirit = sharp.b.ap, turned = sharp.go(MOVE.strikeWind + 1, tap(KEY.strike), hold(KEY.block, MOVE.strikeWind - 2));
  assert.deepEqual(sharp.types(turned), ["wind", "counter"]);
  assert.deepEqual([sharp.a.state, sharp.a.until - sharp.run.tick], ["stun", MOVE.counterStun - 1]);
  assert.equal(sharp.b.ap, spirit + 2 * statsOf("mage").blockGain + statsOf("mage").apTick * (MOVE.strikeWind + 1));
  // Flickering the guard does not make every block a counter: it must have rested first.
  const flicker = yard(1400);
  const blocked = flicker.go(MOVE.strikeWind + 1, tap(KEY.strike), (n) => (n < 2 || n >= MOVE.strikeWind - 2 ? KEY.block : 0));
  assert.deepEqual(flicker.types(blocked), ["wind", "blocked"]);
});

test("the triangle: a strike cuts a spell short, a spell passes a guard, a lunge breaks it", () => {
  // Strike beats spell: the Mage's bolt takes longer to weave than a strike takes to land.
  const cut = yard(1400), spirit = cut.b.ap;
  const events = cut.go(MOVE.strikeWind + 1, tap(KEY.strike), tap(KEY.spell));
  assert.deepEqual(cut.types(events), ["wind", "cast", "hit", "cut"]);
  assert.equal(cut.b.ap, spirit + statsOf("mage").apTick * (MOVE.strikeWind + 1), "a spell cut short costs no spirit");
  assert.equal(cut.b.spellAt, cut.run.tick - 1 + MOVE.cutLock);
  assert.equal(cut.go(40).some((e) => e.type === "loose"), false);

  // Spell beats guard: the bolt lands in full on a gotchi that only guards.
  const through = yard(4000, { cls: "mage", spell: "bolt", rival: 1 }), flown = through.go(40, tap(KEY.spell), hold(KEY.block));
  assert.deepEqual(through.types(flown), ["cast", "loose", "hit"]);
  assert.deepEqual(flown[2], { type: "hit", who: 1, by: "spell", harm: Math.round((SPELLS.bolt.harm * CLASSES.mage.power) / 100) });
  assert.equal(through.a.ap, DUEL.apStart - SPELLS.bolt.cost + 40 * statsOf("mage").apTick + DUEL.freeze * 0);

  // Lunge beats guard: held past the strike, ripe, let fly; the guard breaks and its holder reels.
  const broke = yard(3000), lunge = broke.go(MOVE.chargeReady + MOVE.lungeLift + 6, hold(KEY.strike, 0, MOVE.chargeReady + 1), hold(KEY.block));
  assert.deepEqual(broke.types(lunge), ["wind", "charge", "ripe", "lunge", "broken", "hit"]);
  const blow = lunge[lunge.length - 1];
  assert.deepEqual(blow, { type: "hit", who: 1, by: "lunge", harm: MOVE.lungeHarm + 2 * CLASSES.ninja.edge });
  assert.equal(broke.b.state, "stun");
  assert.ok(broke.b.x > 1500 + MOVE.lungePush - 600, "and it is thrown back");
});

test("a lunge is slipped by a dodge, cut by a strike and can be dropped as a feint", () => {
  // The rival dodges aside the moment the lunge is let fly: the leap finds nothing and its maker stands open.
  const slip = yard(3000), ripe = MOVE.chargeReady + 1;
  const events = slip.go(ripe + MOVE.lungeLift + MOVE.lungeTicks + 1, hold(KEY.strike, 0, ripe), tap(KEY.dodge | 3, ripe + 1));
  assert.deepEqual(slip.types(events, 0), ["wind", "charge", "ripe", "lunge", "miss"]);
  assert.equal(events.some((e) => e.type === "hit"), false);
  assert.deepEqual([slip.a.state, slip.a.until - slip.run.tick], ["recover", MOVE.lungeMiss - 1]);
  assert.equal(slip.b.ap, DUEL.apStart - statsOf("mage").dodgeCost + statsOf("mage").apTick * (ripe + MOVE.lungeLift + MOVE.lungeTicks + 1));

  // A strike reaches a gotchi that gathers a lunge: the charge is lost.
  const cut = yard(1400), struck = cut.go(MOVE.chargeReady + 4, hold(KEY.strike), tap(KEY.strike, 3));
  assert.deepEqual(cut.types(struck), ["wind", "wind", "charge", "hit"]);
  assert.equal(struck[3].who, 0);
  assert.equal(struck.some((e) => e.type === "lunge"), false);

  // Let go before it is ripe, nothing flies; the gotchi is free again almost at once.
  const feint = yard(3000), dropped = feint.go(MOVE.chargeReady + 6, hold(KEY.strike, 0, MOVE.chargeReady - 3));
  assert.deepEqual(feint.types(dropped), ["wind", "charge", "feint"]);
  assert.equal(feint.a.state, "idle");
  // A charge held to the end flies by itself.
  const held = yard(5000), flown = held.go(MOVE.chargeMax + 2, hold(KEY.strike));
  assert.deepEqual(held.types(flown), ["wind", "charge", "ripe", "lunge"]);
});

test("a dodge costs spirit, rests before the next and lets a blow pass", () => {
  const y = yard(1400), spirit = y.a.ap, stats = statsOf("ninja");
  // The blow falls while the gotchi is still in its dodge: it meets nothing.
  const events = y.go(MOVE.strikeWind + 1, tap(KEY.dodge | 3, MOVE.strikeWind - 2), tap(KEY.strike));
  assert.deepEqual(y.types(events), ["wind", "dash", "dodged"]);
  assert.equal(y.a.hp, DUEL.hp);
  assert.equal(y.a.ap, spirit - stats.dodgeCost + stats.apTick * (MOVE.strikeWind + 1));
  y.go(MOVE.dashTicks);
  assert.ok(Math.abs(y.a.z) > MOVE.dashStep * (MOVE.dashTicks - 1), "it has slid aside");
  // Pressed again before the rest is over, nothing happens; after it, the gotchi dodges again.
  assert.deepEqual(y.types(y.go(4, tap(KEY.dodge | 5))), []);
  assert.deepEqual(y.types(y.go(stats.dodgeCool, tap(KEY.dodge | 5, stats.dodgeCool - 6))), ["dash"]);
  // Without spirit there is no dodge.
  const dry = yard(1400);
  dry.a.ap = stats.dodgeCost - 10;
  assert.deepEqual(dry.types(dry.go(1, tap(KEY.dodge | 5))), []);
});

test("spells leave their marks: a cut that bleeds, smoke that slows, a hex that saps and follows", () => {
  const cut = yard(3600), flown = cut.go(60, tap(KEY.spell));
  assert.deepEqual(cut.types(flown).slice(0, 4), ["cast", "loose", "hit", "mark"]);
  assert.equal(flown.filter((e) => e.type === "hit" && e.by === "bleed").length, 4, "the cut bleeds once every twelve ticks for three seconds");
  assert.equal(cut.b.hp, DUEL.hp - SPELLS.shuriken.harm - 4);

  const smoke = yard(4200, { cls: "ninja", spell: "smoke", rival: 2 }), burst = smoke.go(SPELLS.smoke.cast + SPELLS.smoke.lob + 2, tap(KEY.spell));
  assert.deepEqual(smoke.types(burst), ["cast", "loose", "burst", "hit", "mark"]);
  const before = smoke.b.x;
  smoke.go(10, never, () => 5);
  const slowed = smoke.b.x - before, free = yard(4200);
  free.go(10, never, () => 5);
  assert.ok(slowed < (free.b.x - 2100) * 0.75, "a slowed gotchi backs away slower: " + slowed);
  // The bomb falls where the rival stood: one that walks aside from under it is not touched.
  const walked = yard(4200, { cls: "ninja", spell: "smoke", rival: 2 }), missed = walked.go(SPELLS.smoke.cast + SPELLS.smoke.lob + 2, tap(KEY.spell), (n) => (n > SPELLS.smoke.cast ? 3 : 0));
  assert.deepEqual(walked.types(missed), ["cast", "loose", "burst"]);

  const hex = yard(4200, { cls: "mage", spell: "hex", rival: 1 }), chased = hex.go(50, tap(KEY.spell), () => 5);
  assert.ok(chased.some((e) => e.type === "hit" && e.by === "spell"), "the orb follows a gotchi that only backs away");
  assert.ok(hex.b.weakUntil > hex.run.tick);
  Object.assign(hex.a, { x: -700, z: 0 }); Object.assign(hex.b, { x: 700, z: 0 });
  const weak = hex.go(MOVE.strikeWind + 1, never, tap(KEY.strike)).find((e) => e.type === "hit" && e.by === "strike");
  assert.equal(weak.harm, Math.round((MOVE.strikeHarm + CLASSES.ninja.edge) * 0.7), "a hexed gotchi hits softer");
  // A straight bolt is walked around, a dodge lets even the orb pass.
  const aside = yard(5000, { cls: "mage", spell: "bolt", rival: 1 });
  assert.equal(aside.go(40, tap(KEY.spell), () => 3).some((e) => e.type === "hit"), false);
  const through = yard(4200, { cls: "mage", spell: "hex", rival: 1 });
  const dodged = through.go(40, tap(KEY.spell), (n) => (through.run.shots.some((shot) => Math.hypot(shot.x - through.b.x, shot.z - through.b.z) < 1400) ? KEY.dodge | 1 : 0));
  assert.deepEqual(through.types(dodged), ["cast", "loose", "dash", "dodged"]);
});

test("the great spells come once a round, are not shaken by a strike and are answered by a dodge", () => {
  const early = yard(1400);
  assert.deepEqual(early.types(early.go(8, tap(KEY.ult))), [], "not in the first seconds of a round");
  // Shadow Dance: the Ninja takes the strike and whirls on; standing in it costs dearly.
  const dance = yard(1400);
  dance.run.clock = DUEL.ultAfter;
  const whirl = dance.go(12 + MOVE.spinTicks + 2, tap(KEY.ult), tap(KEY.strike, 2));
  assert.deepEqual(dance.types(whirl, 0).slice(0, 3), ["ult", "hit", "spin"]);
  assert.equal(whirl.filter((e) => e.type === "hit" && e.by === "ult").length, 5);
  assert.equal(dance.b.hp, DUEL.hp - 5 * MOVE.spinHarm);
  assert.equal(dance.a.state, "recover");
  assert.deepEqual(dance.types(dance.go(30, tap(KEY.ult, 20))), [], "once a round");
  // A gotchi that backs away and dodges is not reached.
  const fled = yard(2400);
  fled.a.x = -5000; fled.b.x = -2600;
  fled.run.clock = DUEL.ultAfter;
  assert.equal(fled.go(12 + MOVE.spinTicks + 2, tap(KEY.ult), (n) => (n === 10 ? KEY.dodge | 5 : 5)).some((e) => e.type === "hit"), false);

  // Portal Nova: a ring rolls out from the Mage; a guard does not help, a dodge through it does.
  const nova = yard(3000, { cls: "mage", spell: "bolt", rival: 1 });
  nova.run.clock = DUEL.ultAfter;
  const ring = nova.go(18 + 10, tap(KEY.ult), hold(KEY.block));
  assert.deepEqual(nova.types(ring), ["ult", "nova", "hit"]);
  assert.deepEqual(ring[2], { type: "hit", who: 1, by: "ult", harm: MOVE.novaHarm });
  const leapt = yard(3000, { cls: "mage", spell: "bolt", rival: 1 });
  leapt.run.clock = DUEL.ultAfter;
  const passed = leapt.go(18 + 12, tap(KEY.ult), (n) => (leapt.run.waves[0]?.r >= 1500 ? KEY.dodge | 1 : 0));
  assert.deepEqual(leapt.types(passed), ["ult", "nova", "dash", "dodged"]);
  assert.equal(leapt.b.hp, DUEL.hp);
});

test("the ring closes, the rift burns outside it and a round that runs out goes to the healthier gotchi", () => {
  assert.deepEqual([ringAt(0), ringAt(DUEL.ringHold), ringAt(DUEL.ringClosed), ringAt(DUEL.roundTicks)], [DUEL.ringStart, DUEL.ringStart, DUEL.ringEnd, DUEL.ringEnd]);
  for (let t = 1; t <= DUEL.roundTicks; t++) assert.ok(ringAt(t) <= ringAt(t - 1));
  const y = yard(1400);
  y.b.x = DUEL.ringStart + 200; y.a.x = y.b.x - 3000;
  const burnt = y.go(40);
  assert.equal(burnt.filter((e) => e.type === "hit" && e.by === "burn" && e.who === 1).length, 10);
  assert.equal(y.a.hp, DUEL.hp);
  y.go(40, never, () => 1);
  assert.ok(Math.hypot(y.b.x, y.b.z) <= DUEL.floor, "nobody leaves the floor");
  // Nobody moves: the closing ring burns both, the clock runs out, and the one with more health takes the round.
  const still = yard(DUEL.apart);
  still.a.hp = DUEL.hp - 1;
  const out = still.go(DUEL.roundTicks);
  assert.deepEqual(out[out.length - 1], { type: "round", round: 1, winner: 1, by: "time" });
  assert.equal(still.run.phase, "break");
  assert.deepEqual(still.run.wins, [0, 1]);
  assert.equal(still.run.rounds[0].ticks, DUEL.roundTicks);
});

test("between rounds three boons are offered, one is taken and the next round starts fresh", () => {
  const y = yard(1400);
  y.b.hp = 1;
  y.go(MOVE.strikeWind + 1, tap(KEY.strike));
  const run = y.run, [a, b] = run.fighters, offers = run.offers[0];
  assert.deepEqual([run.phase, run.wins, run.round], ["break", [1, 0], 1]);
  assert.equal(new Set(offers).size, 3);
  assert.ok(offers.every((id) => BOON_IDS.includes(id)));
  assert.equal(b.boons.length, 1, "the rival has chosen its own at once");
  assert.ok(run.offers[1].includes(b.boons[0]));
  assert.deepEqual(duelStep(run, KEY.strike), [], "nothing moves until a boon is taken");
  assert.equal(pick(run, 3), null);
  const tick = run.tick, taken = pick(run, 1);
  assert.deepEqual(taken, [{ type: "boon", who: 0, boon: offers[1] }, { type: "start", round: 2 }]);
  assert.deepEqual(a.stats, statsOf("ninja", [offers[1]]));
  assert.deepEqual([run.phase, run.round, run.clock, run.freeze, run.tick], ["fight", 2, 0, DUEL.freeze, tick]);
  assert.deepEqual([a.x, b.x, a.z, b.z, a.hp, b.hp, a.ap, b.state], [-DUEL.apart / 2, DUEL.apart / 2, 0, 0, a.stats.hp, b.stats.hp, DUEL.apStart, "idle"]);
  assert.equal(pick(run, 0), null, "a boon is taken only between rounds");
  // Every boon changes what its words promise.
  const base = statsOf("mage");
  assert.equal(statsOf("mage", ["hide"]).hp, base.hp + 15);
  assert.ok(statsOf("mage", ["well"]).apTick > base.apTick && statsOf("mage", ["feet"]).dodgeCool < base.dodgeCool && statsOf("mage", ["feet"]).dodgeCost < base.dodgeCost);
  assert.ok(statsOf("mage", ["hand"]).strike > base.strike && statsOf("mage", ["hand"]).lunge > base.lunge && statsOf("mage", ["might"]).power > base.power);
  assert.ok(statsOf("mage", ["haste"]).castLess > 0 && statsOf("mage", ["haste"]).cool < 100 && statsOf("mage", ["wind"]).mend > 0);
  assert.ok(statsOf("mage", ["ward"]).blockGain > base.blockGain && statsOf("mage", ["ward"]).counter > base.counter);
  // The second boon offered is never one already held.
  run.fighters[1].hp = 1;
  while (run.freeze) duelStep(run, 0, 0);
  a.x = -700; b.x = 700;
  for (let n = 0; n <= MOVE.strikeWind; n++) duelStep(run, n ? 0 : KEY.strike, 0);
  assert.equal(run.over, "won");
  assert.deepEqual(duelResult(run).kept, DUEL_PAY[1]);
});

test("a duel is a pure function of its seed and keys, and its record replays to the same end", () => {
  for (const [cls, spell] of KITS) for (let rival = 1; rival <= 3; rival++) for (const seed of [3, 0x51a7e, 0xfeedbeef]) {
    const setup = { cls, spell, rival }, a = fight(seed, setup, mind(2)), b = fight(seed, setup, mind(2));
    assert.deepEqual(a.seen, b.seen);
    assert.deepEqual(a.result, b.result);
    const record = parseDuel(a.text);
    assert.deepEqual(record, { setup, entries: a.entries });
    assert.deepEqual(replayDuel(seed, record), a.result);
    assert.ok(a.text.length < 6000, "a record stays small: " + a.text.length);
    assert.ok(a.result.ticks >= 2 * DUEL.freeze && a.result.ticks <= 3 * (DUEL.roundTicks + DUEL.freeze));
    assert.equal(a.result.wins + a.result.losses, a.run.rounds.length);
    assert.equal(Math.max(a.result.wins, a.result.losses), DUEL.toWin);
    assert.equal(a.result.rank, a.result.cause === "won" ? rival : 0);
    const other = fight(seed + 1, setup, mind(2));
    assert.notDeepEqual(other.seen, a.seen, "another seed is another duel");
  }
  // The Champion takes its class from the seed and always carries the second spell of that class.
  const kinds = new Set();
  for (let seed = 1; seed <= 40; seed++) { const champion = rivalOf(seed, 3); kinds.add(champion.cls); assert.equal(champion.spell, CLASSES[champion.cls].spells[1]); }
  assert.equal(kinds.size, 2);
  assert.deepEqual([rivalOf(5, 1).name, rivalOf(5, 2).cls, rivalOf(5, 4), createDuel(5, { cls: "ninja", spell: "bolt", rival: 1 })], ["Bramble", "mage", null, null]);
});

test("the rivals stand in a ladder: an idle gotchi loses to all, a strike-only gotchi is read, skill climbs", () => {
  const seeds = Array.from({ length: 16 }, (_, n) => 4242 + n * 7919);
  const wins = (pilot, rival, kit = KITS[0]) => seeds.filter((seed) => fight(seed, { cls: kit[0], spell: kit[1], rival }, pilot).result.cause === "won").length;
  const masher = (run) => (run.fighters[0].state === "idle" && !(run.fighters[0].mask & KEY.strike) ? KEY.strike : 0) | 1;
  for (let rival = 1; rival <= 3; rival++) {
    const lost = fight(77, { cls: "mage", spell: "bolt", rival }, never);
    assert.deepEqual([lost.result.cause, lost.result.wins, lost.result.rank, lost.result.kept], ["lost", 0, 0, { fud: 0, fomo: 0, alpha: 0, kek: 0 }]);
    assert.equal(wins(() => KEY.block, rival), 0, "a gotchi that only guards never wins against rank " + rival);
  }
  const mash = [1, 2, 3].map((rival) => wins(masher, rival));
  assert.ok(mash[0] >= 8, "striking alone often beats the Novice: " + mash);
  assert.ok(mash[1] <= 6 && mash[2] <= 3, "but the Adept and the Champion read it: " + mash);
  for (const kit of KITS) {
    assert.ok(wins(mind(3), 1, kit) >= seeds.length - 2, "a Champion's mind nearly always beats the Novice with " + kit);
    assert.ok(wins(mind(3), 2, kit) >= 9, "and mostly the Adept with " + kit);
    assert.ok(wins(mind(1), 2, kit) <= 1 && wins(mind(1), 3, kit) === 0, "a Novice's mind does not climb with " + kit);
    const even = wins(mind(3), 3, kit);
    assert.ok(even >= 4 && even <= 13, "against its equal a mind wins some and loses some with " + kit + ": " + even);
  }
});

test("a record that cannot be a duel is refused", () => {
  const seed = 31337, setup = { cls: "ninja", spell: "smoke", rival: 1 }, won = fight(seed, setup, mind(3));
  assert.equal(won.result.cause, "won");
  assert.deepEqual(parseDuel("h011"), { setup, entries: [] });
  for (const text of [null, 7, "", "011", "h211", "h021", "h010", "h014", "h011.5x3", "h011.5i512", "h011.5i9", "h011.5u3", "h011.-1i1", "h011.1i1.", "h011." + "1i1.".repeat(20_000)]) assert.equal(parseDuel(text), null, String(text).slice(0, 20));
  assert.deepEqual(parseDuel("h101.30i17.2i1.900u2"), { setup: { cls: "mage", spell: "bolt", rival: 1 }, entries: [[30, "i", 17], [32, "i", 1], [932, "u", 2]] });
  const entries = won.entries, at = entries.findIndex((entry) => entry[1] === "u");
  assert.deepEqual(replayDuel(seed, { setup, entries }), won.result);
  assert.equal(replayDuel(seed, { setup, entries: [] }), null, "no keys at all: the boon between rounds was never taken, the duel never ended");
  assert.equal(replayDuel(seed, { setup, entries: [...entries, [won.result.ticks + 5, "i", 1]] }), null, "keys after the end");
  assert.equal(replayDuel(seed, { setup, entries: [[5, "i", 1], [3, "i", 0]] }), null, "out of order");
  assert.equal(replayDuel(seed, { setup, entries: [[5, "u", 0]] }), null, "a boon outside a break");
  assert.equal(replayDuel(seed, { setup: { cls: "ninja", spell: "hex", rival: 1 }, entries }), null, "a spell of another class");
  if (at >= 0) {
    assert.equal(replayDuel(seed, { setup, entries: entries.filter((_, n) => n !== at) }), null, "the boon between rounds was not taken");
    assert.equal(replayDuel(seed, { setup, entries: entries.map((entry, n) => (n === at ? [entry[0] + 1, "u", entry[2]] : entry)) }), null, "the boon is taken at the round's end, not later");
  }
});

/** Starts a duel through the server and fights it with a scripted pilot; the clock is moved past its length. */
function duel(world, who, setup, pilot) {
  const round = who.act("game-start", { game: "duel" }).games.round, fought = fight(round.seed, setup, pilot);
  world.clock.tick += fought.result.ticks * DUEL.tickMs + 2000;
  return { round, moves: fought.text, result: fought.result };
}

test("a duel is replayed by the server, pays by the rival's rank and opens the next rival", (t) => {
  const w = world(t), ada = w.join("Ada");
  w.patch("ada", (p) => { p.alchemica = { fud: 5, fomo: 4, alpha: 3, kek: 2 }; });
  const before = ada.state(), kit = { cls: "mage", spell: "bolt" };
  const first = duel(w, ada, { ...kit, rival: 1 }, mind(3));
  assert.equal(first.round.game, "duel");
  const ticket = randomUUID(), done = ada.act("game-finish", { round: first.round.id, moves: first.moves }, ticket), last = done.games.last;
  assert.deepEqual([last.game, last.round, last.cause, last.rival, last.rank, last.wins, last.score, last.unpaid, last.record], ["duel", first.round.id, "won", 1, 1, 2, first.result.score, 0, true]);
  assert.deepEqual(last.kept, DUEL_PAY[0]);
  for (const kind of WATCH_KINDS) {
    assert.equal(last.gained[kind], DUEL_PAY[0][kind] * SHARD_AMOUNT[kind]);
    assert.equal(done.alchemica[kind], before.alchemica[kind] + last.gained[kind]);
  }
  assert.match(done.message, /^Aarena Duel: \+\d+ FUD, \+\d+ FOMO, \+\d+ ALPHA\.$/);
  assert.equal(done.games.satchel.used, sum(DUEL_PAY[0]));
  assert.deepEqual([done.games.list[2].best, done.games.list[2].far, done.games.list[2].plays], [first.result.score, 1, 1]);
  assert.equal(done.balance, before.balance, "no QGOLD moves in a duel");
  assert.equal(w.read().treasury ?? 0, 0);
  const again = ada.act("game-finish", { round: first.round.id, moves: first.moves }, ticket);
  assert.deepEqual(again.alchemica, done.alchemica);
  assert.throws(() => ada.act("game-finish", { round: first.round.id, moves: first.moves }), /already settled/);

  // The Champion does not answer before the Adept is beaten, however the duel went.
  const early = duel(w, ada, { ...kit, rival: 3 }, never);
  assert.throws(() => ada.act("game-finish", { round: early.round.id, moves: early.moves }), /does not answer your challenge yet/);
  assert.equal(ada.state().games.round.id, early.round.id, "the round stays open for a duel that is allowed");
  // A lost duel pays only for a round taken; the standing and the best score stay.
  const round = ada.state().games.round, lost = fight(round.seed, { ...kit, rival: 2 }, never);
  w.clock.tick += lost.result.ticks * DUEL.tickMs + 2000;
  const fallen = ada.act("game-finish", { round: round.id, moves: lost.text });
  assert.deepEqual([fallen.games.last.cause, fallen.games.last.rank, fallen.games.last.record, fallen.games.last.kept], ["lost", 0, false, { fud: 0, fomo: 0, alpha: 0, kek: 0 }]);
  assert.equal(fallen.message, "The Aarena kept its shards this time.");
  assert.deepEqual(fallen.alchemica, done.alchemica);
  assert.deepEqual([fallen.games.list[2].best, fallen.games.list[2].far, fallen.games.list[2].plays], [first.result.score, 1, 2]);
  // Beating the Adept pays more and opens the Champion.
  let second = null;
  for (let n = 0; n < 12 && !second; n++) {
    const tried = duel(w, ada, { ...kit, rival: 2 }, mind(3)), reply = ada.act("game-finish", { round: tried.round.id, moves: tried.moves });
    if (tried.result.cause === "won") second = reply;
    else assert.equal(sum(reply.games.last.kept), tried.result.wins * sum(ROUND_PAY), "a round taken in a lost duel pays a little");
  }
  assert.ok(second, "a Champion's mind beats the Adept within a dozen duels");
  assert.deepEqual([second.games.last.rank, second.games.last.kept, second.games.list[2].far], [2, DUEL_PAY[1], 2]);
  const top = duel(w, ada, { ...kit, rival: 3 }, never);
  assert.equal(ada.act("game-finish", { round: top.round.id, moves: top.moves }).games.last.cause, "lost", "now the Champion answers");
});

test("a duel cannot end sooner than its ticks take, and a faded or unfinished one is refused", (t) => {
  const w = world(t), ada = w.join("Ada"), setup = { cls: "ninja", spell: "shuriken", rival: 1 };
  const round = ada.act("game-start", { game: "duel" }).games.round, fought = fight(round.seed, setup, mind(3));
  w.clock.tick += fought.result.ticks * DUEL.tickMs - CLOCK_SLACK_MS - 1000;
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: fought.text }), /sooner than its clock allows/);
  w.clock.tick += 3000;
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: "12f3" }), /cannot be read/);
  const cut = encodeDuel(setup, fought.entries.slice(0, 3));
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: cut + ".4000i1" }), /does not match its field/);
  assert.equal(ada.act("game-finish", { round: round.id, moves: fought.text }).games.last.cause, "won");
  const late = ada.act("game-start", { game: "duel" }).games.round;
  w.clock.tick += 21 * 60_000;
  assert.equal(ada.state().games.round, null);
  assert.throws(() => ada.act("game-finish", { round: late.id, moves: fight(late.seed, setup, mind(3)).text }), /faded/);
});

// ---- Crystal Hunt ------------------------------------------------------------

const huntSum = (purse) => purse.fud + purse.fomo + purse.alpha + purse.kek;
/** The cells of each vein of a quarry, in order. */
const veinCells = (q) => VEINS.map((_, v) => [...q.vein.keys()].filter((cell) => q.vein[cell] === v));

test("a quarry is a pure function of its seed: four boulders, five straight veins that never touch along a side, one lost thing", () => {
  const relics = new Set();
  for (let s = 1; s <= 3000; s++) {
    const seed = Math.imul(s, 0x9e3779b1) >>> 0, q = createQuarry(seed), again = createQuarry(seed);
    assert.equal(q.seed, seed, "every seed digs its own quarry");
    assert.deepEqual([[...q.rock], [...q.vein], q.relic, q.relicName], [[...again.rock], [...again.vein], again.relic, again.relicName]);
    assert.equal(q.rock.reduce((n, r) => n + r, 0), HUNT.rocks);
    veinCells(q).forEach((cells, v) => {
      assert.equal(cells.length, VEINS[v].length);
      const step = cells.length > 1 ? cells[1] - cells[0] : 1;
      assert.ok(step === 1 || step === HUNT.size, "a vein runs straight");
      cells.forEach((cell, i) => {
        assert.equal(cell, cells[0] + i * step);
        assert.ok(!q.rock[cell]);
        if (step === 1) assert.equal(Math.floor(cell / HUNT.size), Math.floor(cells[0] / HUNT.size), "a vein across keeps to its row");
        for (const next of around(cell, false)) assert.ok(q.vein[next] < 0 || q.vein[next] === v, "veins never touch along a side");
      });
    });
    assert.ok(!q.rock[q.relic] && q.vein[q.relic] < 0, "the lost thing lies in plain earth");
    relics.add(q.relicName);
  }
  assert.equal(relics.size, RELICS.length);
});

test("a dig costs oil and reads the glow, a whole vein pours oil back, a chime is free and the lantern runs dry", () => {
  const seed = 0x51ed5, q = createQuarry(seed), hunt = createHunt(seed), veins = veinCells(q);
  const earth = [...q.vein.keys()].filter((cell) => q.vein[cell] < 0 && !q.rock[cell] && cell !== q.relic);
  // Plain earth tells how many crystals sleep in the eight cells around it.
  const [plain] = huntAct(hunt, ["d", earth[0]]);
  assert.deepEqual(plain, { type: "earth", cell: earth[0], glow: glowAt(q, earth[0]), glint: around(earth[0]).includes(q.relic) });
  assert.equal(hunt.oil, HUNT.oil - 1);
  assert.equal(huntAct(hunt, ["d", earth[0]]), null, "a cell is dug once");
  assert.equal(huntAct(hunt, ["d", q.rock.indexOf(1)]), null, "a boulder is not dug");
  // A chime costs no oil and hears which of nine cells hold crystal.
  const centre = veins[0][0], [chime] = huntAct(hunt, ["c", centre]);
  assert.deepEqual(chime.sings, [centre, ...around(centre)].filter((cell) => q.vein[cell] >= 0).sort((a, b) => a - b));
  assert.equal(hunt.oil, HUNT.oil - 1);
  assert.equal(faceOf(hunt).cells[centre].sings, true);
  // The FUD vein of three: two crystals, then the third makes it whole, pays a shard more and gives a dig back.
  for (const cell of veins[0].slice(0, 2)) assert.deepEqual(huntAct(hunt, ["d", cell]), [{ type: "crystal", cell, kind: "fud", vein: 0, whole: false }]);
  assert.equal(hunt.oil, HUNT.oil - 3);
  assert.deepEqual(huntAct(hunt, ["d", veins[0][2]]), [{ type: "crystal", cell: veins[0][2], kind: "fud", vein: 0, whole: true }]);
  assert.equal(hunt.oil, HUNT.oil - 3, "the whole vein poured its dig back");
  assert.deepEqual(faceOf(hunt).kept, { fud: 4, fomo: 0, alpha: 0, kek: 0 });
  // The lone KEK crystal is whole at once but pays no shard more: a vein of one is its own prize.
  huntAct(hunt, ["d", veins[4][0]]);
  assert.deepEqual(faceOf(hunt).kept, { fud: 4, fomo: 0, alpha: 0, kek: 1 });
  assert.equal(hunt.points, 3 * HUNT_POINTS.fud + HUNT_POINTS.kek + 2 * HUNT_POINTS.vein);
  // The second chime is the last.
  assert.ok(huntAct(hunt, ["c", 0]));
  assert.equal(canAct(hunt, ["c", 7]), false);
  // The rest of the oil goes into earth; the hunt ends dry and keeps everything it dug.
  const rest = earth.slice(1).filter((cell) => !hunt.dug[cell]);
  let events = null;
  while (hunt.oil > 0) events = huntAct(hunt, ["d", rest.shift()]);
  assert.deepEqual(events.at(-1), { type: "over", cause: "dry" });
  assert.equal(huntAct(hunt, ["x"]), null, "a finished hunt takes no more actions");
});

test("a quarry dug clean pays KEK and its oil, a lost thing pays ALPHA, and a hunt replays from its text", () => {
  for (const seed of [3, 0xabcdef, 0x7fffffff]) {
    const q = createQuarry(seed), actions = [["d", q.relic], ...veinCells(q).flat().map((cell) => ["d", cell])];
    const hunt = huntOf(seed, actions);
    assert.equal(hunt.over, "clear");
    const result = replayHunt(seed, actions);
    assert.deepEqual(result.kept, { fud: 5 + 2, fomo: 3 + 1, alpha: 2 + 1 + 1, kek: 1 + 1 }, "every crystal, a shard per long vein, the lost thing and the clean quarry");
    assert.equal(huntSum(result.kept), 17);
    assert.deepEqual([result.cause, result.crystals, result.veins, result.relic, result.oil, result.ticks, result.seed], ["clear", 11, 5, q.relicName, HUNT.oil - 12 + 5, 12, seed]);
    assert.equal(result.score, 5 * HUNT_POINTS.fud + 3 * HUNT_POINTS.fomo + 2 * HUNT_POINTS.alpha + HUNT_POINTS.kek + 5 * HUNT_POINTS.vein + HUNT_POINTS.relic + HUNT_POINTS.clear + result.oil * HUNT_POINTS.oil);
    const text = encodeHunt(actions);
    assert.deepEqual(parseHunt(text), actions);
    assert.deepEqual(replayHunt(seed, parseHunt(text)), result);
  }
  assert.deepEqual(parseHunt("c20.d14.x"), [["c", 20], ["d", 14], ["x"]]);
  assert.deepEqual(parseHunt(""), []);
  for (const bad of ["d", "d123", "e4", "x2", "d4..d5", "d4.", 7, null, Array(HUNT.maxActions + 1).fill("x").join(".")]) assert.equal(parseHunt(bad), null, String(bad));
  assert.equal(replayHunt(1, [["d", 36]]), null, "no cell beyond the quarry");
  assert.equal(replayHunt(1, [["d", 0]]) === null || createQuarry(1).rock[0] === 0, true);
  assert.equal(replayHunt(1, [["x"], ["d", 1]]), null, "nothing after climbing out");
  assert.equal(replayHunt(1, [["c", 4]]), null, "a hunt that is not over has no result");
});

test("a hunt is dug through the server: the seed stays hidden, every dig is answered and climbing out books the shards", (t) => {
  const w = world(t), ada = w.join("Ada"), before = ada.state();
  const round = ada.act("game-start", { game: "hunt" }).games.round;
  assert.deepEqual([round.game, round.seed], ["hunt", 0], "the browser is not told the seed of a hidden quarry");
  assert.equal(round.face.cells.filter((cell) => cell.rock).length, HUNT.rocks);
  assert.equal(round.face.cells.filter((cell) => cell.dug || "sings" in cell).length, 0, "nothing else is shown before the first dig");
  assert.deepEqual([round.face.oil, round.face.chimes, round.face.left, round.face.seeker], [HUNT.oil, HUNT.chimes, 11, null]);
  const seed = w.read().players.ada.games.round.seed, q = createQuarry(seed), veins = veinCells(q);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: "x" }), /Climb out of the quarry/);
  assert.throws(() => ada.act("game-dig", { round: round.id, act: "d4.d5" }), /no way to dig/);
  assert.throws(() => ada.act("game-dig", { round: "1-nope", act: "d4" }), /already over/);
  assert.throws(() => ada.act("game-dig", { round: round.id, act: "d" + q.rock.indexOf(1) }), /cannot be dug/);
  // A chime and a dig, each answered in the quarry's words.
  const chimed = ada.act("game-dig", { round: round.id, act: "c" + veins[1][1] });
  assert.match(chimed.message, /^The chime sings over \d+ cells?\.$/);
  for (const cell of chimed.games.round.face.cells) assert.ok(!cell.kind, "a chime never tells the kind");
  const ticket = randomUUID(), dug = ada.act("game-dig", { round: round.id, act: "d" + veins[1][0] }, ticket);
  assert.equal(dug.message, "A FOMO crystal!");
  assert.deepEqual(dug.games.round.face.cells[veins[1][0]], { dug: "crystal", kind: "fomo", vein: 1 });
  assert.equal(dug.games.round.face.oil, HUNT.oil - 1);
  assert.deepEqual(ada.act("game-dig", { round: round.id, act: "d" + veins[1][0] }, ticket).games.round.face, dug.games.round.face, "a dig asked again under its receipt is answered once");
  assert.throws(() => ada.act("game-dig", { round: round.id, act: "d" + veins[1][0] }), /cannot be dug/);
  for (const cell of veins[1].slice(1)) ada.act("game-dig", { round: round.id, act: "d" + cell });
  assert.equal(sum(ada.state().alchemica), sum(before.alchemica), "nothing is booked while the hunt goes on");
  const out = ada.act("game-dig", { round: round.id, act: "x" }), last = out.games.last;
  assert.deepEqual([last.game, last.round, last.cause, last.crystals, last.veins, last.seed, last.unpaid, last.record], ["hunt", round.id, "out", 3, 1, seed, 0, true]);
  assert.deepEqual(last.kept, { fud: 0, fomo: 4, alpha: 0, kek: 0 });
  assert.equal(out.alchemica.fomo, before.alchemica.fomo + 4 * SHARD_AMOUNT.fomo);
  assert.equal(out.message, "Crystal Hunt: +" + 4 * SHARD_AMOUNT.fomo + " FOMO.");
  assert.equal(out.games.round, null);
  assert.deepEqual([out.games.list[3].best, out.games.list[3].far, out.games.list[3].plays], [last.score, 3, 1]);
  assert.equal(out.balance, before.balance, "no QGOLD moves in a hunt");
  assert.throws(() => ada.act("game-dig", { round: round.id, act: "d0" }), /already over/);
});

test("a hunt left in the quarry climbs out when a new round begins, and the lost thing may finish a dweller's errand", (t) => {
  const w = world(t), ada = w.join("Ada");
  const first = ada.act("game-start", { game: "hunt" }).games.round, q = createQuarry(w.read().players.ada.games.round.seed);
  ada.act("game-dig", { round: first.id, act: "d" + veinCells(q)[4][0] });
  const hop = ada.act("game-start", { game: "hop" });
  assert.match(hop.message, /^Crystal Hunt: \+1 KEK\. The field lies open before you\.$/);
  assert.deepEqual([hop.games.last.game, hop.games.last.cause, hop.games.last.kept.kek], ["hunt", "out", 1]);
  assert.equal(hop.games.round.game, "hop");
  // An unturned quarry is simply set aside.
  ada.act("game-start", { game: "hunt" });
  assert.equal(ada.act("game-start", { game: "hunt" }).games.last.round, first.id);
  // A dweller has asked for a keepsake lost under the quarry.
  w.patch("ada", (p) => {
    p.wild = { day: "2026-11-21", gifts: {}, done: {}, errands: 0, epic: null, epics: 0, licks: {}, errand: { day: "2026-11-21", from: "d1", name: "Mirela", type: "relic", need: 1, have: 0, to: null, reward: { kind: "fomo", amount: 9 } } };
  });
  const round = ada.state().games.round, seed = w.read().players.ada.games.round.seed, relic = createQuarry(seed).relic;
  assert.equal(round.face.seeker, "Mirela");
  const held = ada.state().alchemica.fomo, found = ada.act("game-dig", { round: round.id, act: "d" + relic });
  assert.match(found.message, new RegExp("^Your spade turns up " + createQuarry(seed).relicName + "!"));
  assert.equal(found.games.round.face.relic, createQuarry(seed).relicName);
  const out = ada.act("game-dig", { round: round.id, act: "x" });
  assert.match(out.message, /^Crystal Hunt: \+1 ALPHA\. Errand done for Mirela: \+9 FOMO\.$/);
  assert.equal(out.games.last.errand, "Errand done for Mirela: +9 FOMO.");
  assert.equal(out.alchemica.fomo, held + 9);
  assert.equal(w.read().players.ada.wild.errand, null);
});

// Portal Run.
const runSum = (purse) => RUN_KINDS.reduce((n, kind) => n + purse[kind], 0);
/**
 * A runner that reads the road ahead: it jumps thorns and pits, slides under bars, dashes into a Lickquidator
 * (or jumps onto it while resting), and before the Warden it answers each tell and dashes in while it reels.
 * `late` ticks of lateness on every answer; `skip` answers only every so many obstacles.
 */
function runner(seed, { late = 0, skip = 0, idleAtWarden = false } = {}) {
  const run = createRift(seed), presses = [], seen = new Set();
  while (!run.over) {
    let act = null;
    const speed = RUN.pace[run.stretch] * (run.dash > 0 ? 2 : 1);
    if (run.phase === "road") {
      const front = run.x + RUN.half;
      const next = run.track.items.find((it) => it.type !== "shard" && it.type !== "lick" && it.x1 > run.x - RUN.half);
      const lick = run.licks.filter((l) => !run.gone.has(l.id) && l.wake !== null && lickAt(l, run.tick) + 350 > run.x - RUN.half)
        .sort((a, b) => lickAt(a, run.tick) - lickAt(b, run.tick))[0];
      const ahead = [];
      if (next) ahead.push({ id: next.id, type: next.type, t: (next.x0 - front) / speed });
      if (lick) ahead.push({ id: "l" + lick.id, type: "lick", t: (lickAt(lick, run.tick) - 350 - front) / (speed + RUN.walk) });
      const c = ahead.sort((a, b) => a.t - b.t)[0];
      if (c) seen.add(c.id);
      if (c && !(skip && seen.size % skip === 0)) {
        if (c.type === "thorn" && c.t <= 4 - late) act = "j";
        else if (c.type === "pit" && c.t <= 2 - late) act = "j";
        else if (c.type === "bar" && c.t <= 3 - late) act = "s";
        else if (c.type === "lick") act = run.rest === 0 && c.t <= 3 - late ? "d" : run.rest > 0 && c.t <= 5 - late ? "j" : null;
      }
    } else if (!idleAtWarden) {
      const w = run.warden, at = w.timer - late;
      if (w.state === "daze") act = "d";
      else if (w.state === "tell" && (w.attack.type === "sweep" || w.attack.type === "stomp") && at <= 2 && at > -1) act = "j";
      else if (w.state === "tell" && (w.attack.type === "swing" || w.attack.type === "spit") && at <= 4 && at > 0) act = "s";
    }
    if (act && !canRun(run, act)) act = null;
    if (act) presses.push([run.tick, act]);
    runStep(run, act);
  }
  return { run, presses, result: runResult(run) };
}

test("a rift road is a pure function of its seed: three gates, a breather at every start, shards low and one ALPHA high", () => {
  for (const seed of [1, 0x2b1f7, 0xc0ffee, 0xfeedbeef]) {
    const a = createTrack(seed), b = createTrack(seed);
    assert.deepEqual(a, b);
    assert.deepEqual(a.gates, [110_000, 220_000, 330_000]);
    assert.equal(a.end, 330_000);
    assert.ok(CAGED.includes(a.caged));
    for (let s = 0; s < RUN.stretches; s++) {
      const from = s * RUN.stretchPaces * 1000, to = from + RUN.stretchPaces * 1000;
      const here = a.items.filter((it) => it.x0 >= from && it.x0 < to), hazards = here.filter((it) => it.type !== "shard");
      assert.ok(hazards.length >= 6, "stretch " + s + " has a road to run: " + hazards.length);
      assert.ok(hazards.every((it) => it.x0 >= from + 12_000 && it.x1 < to), "a breather after each gate and none on it");
      for (let i = 1; i < hazards.length; i++) assert.ok(hazards[i].x0 - hazards[i - 1].x1 >= 6800, "room between two obstacles");
      const shards = here.filter((it) => it.type === "shard");
      assert.deepEqual(shards.filter((it) => it.y === 500).map((it) => it.kind), [["fud", "fud"], ["fud", "fud"], ["fomo", "fomo"]][s]);
      const high = shards.filter((it) => it.y > 500);
      assert.ok(high.length <= 1 && high.every((it) => it.kind === "alpha"));
      for (const it of high) assert.ok(hazards.some((h) => (h.type === "thorn" || h.type === "pit") && it.x0 > h.x0 && it.x0 < h.x1), "the ALPHA floats over a thorn or a pit");
    }
  }
});

test("a thorn trips a gotchi that does not jump, a pit costs the wave's lead, and a gotchi that never presses is caught", () => {
  const seed = 0x51a7e, run = createRift(seed), hits = [];
  while (!run.over) for (const event of runStep(run)) if (event.type === "hit") hits.push(event.what);
  const result = runResult(run);
  assert.equal(result.cause, "caught");
  assert.ok(result.paces < RUN.stretchPaces, "the wave takes it in the first stretch: " + result.paces);
  assert.deepEqual([result.gates, result.strikes, result.freed, result.hearts], [0, 0, null, RUN.hearts]);
  assert.ok(hits.length >= 2 && hits.every((what) => ["thorn", "bar", "pit", "lick"].includes(what)), hits.join());
  // A stumble slows the gotchi, and the wave closes in by what it lost.
  const trip = createRift(seed);
  while (!trip.over && trip.stumble === 0) runStep(trip);
  const lead = trip.lead, x = trip.x;
  runStep(trip);
  assert.equal(trip.x - x, Math.floor((RUN.pace[0] * RUN.stumblePace) / 100));
  assert.equal(trip.lead, lead - (RUN.pace[0] - (trip.x - x)) + RUN.leadRegen);
});

test("a jump clears a thorn, a slide passes under a bar, a dash or a stomp banishes a Lickquidator", () => {
  const seed = 0x2b1f7, { result } = runner(seed);
  assert.equal(result.cause, "freed");
  assert.ok(result.banished >= 1, "Lickquidators were banished on the way: " + result.banished);
  // On the same road, a press at the right moment and none at all.
  const track = createTrack(seed);
  for (const type of ["thorn", "bar"]) {
    const item = track.items.find((it) => it.type === type), act = type === "thorn" ? "j" : "s";
    const clean = createRift(seed), lazy = createRift(seed);
    // Run both up to the moment the careful one acts, a few ticks before contact.
    const lead = type === "thorn" ? 4 : 3;
    while ((item.x0 - (clean.x + RUN.half)) / RUN.pace[0] > lead) { runStep(clean); runStep(lazy); }
    let hurt = 0, lazyHurt = 0;
    for (const event of runStep(clean, act)) if (event.type === "hit") hurt++;
    while (clean.x < item.x1 + 1000) for (const event of runStep(clean)) if (event.type === "hit") hurt++;
    while (lazy.x < item.x1 + 1000) for (const event of runStep(lazy)) if (event.type === "hit" && event.what === type) lazyHurt++;
    assert.equal(hurt, 0, "a " + type + " is passed with " + act);
    assert.equal(lazyHurt, 1, "and trips the one that does not");
  }
});

test("a skilled runner sets the caged gotchi free on every road, and its presses replay to the same result", () => {
  const freed = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const { presses, result } = runner(seed * 0x9e3779b1 >>> 0);
    assert.equal(result.cause, "freed", "seed " + seed);
    assert.deepEqual([result.gates, result.strikes, result.paces], [RUN.stretches, RUN.strikes, RUN.stretches * RUN.stretchPaces]);
    const track = createTrack(seed * 0x9e3779b1 >>> 0), lying = track.items.filter((it) => it.type === "shard").length, licks = track.items.filter((it) => it.type === "lick").length;
    assert.ok(result.kept.alpha >= WARDEN_PAY.alpha && result.kept.kek === WARDEN_PAY.kek, "the Warden's pay is added");
    assert.ok(runSum(result.kept) <= lying + licks + WARDEN_PAY.alpha + WARDEN_PAY.kek, "no more than the road holds");
    assert.ok(result.banished <= licks && result.score > result.paces);
    assert.deepEqual(replayRun(seed * 0x9e3779b1 >>> 0, parseRun(encodeRun(presses))), result);
    freed.add(result.freed);
  }
  assert.ok(freed.size >= 6, "many different gotchis wait in the cages: " + freed.size);
});

test("the Warden announces each blow: sweep and stomp are jumped, a swing slid under, spit slid or dashed through", () => {
  for (let n = 0; n < 40; n++) {
    const a = attackOf(7, n, n % 3);
    assert.ok(["sweep", "swing", "stomp", "spit"].includes(a.type));
    assert.equal(a.tell, Math.max(14, 30 - (n % 3) * 5), "the tell grows shorter with every strike");
    assert.ok(ACTIVE[a.type] >= 3);
  }
  // A gotchi that stands still before the Warden loses its three hearts, but keeps the road's shards.
  const seed = 0x2b1f7, idle = runner(seed, { idleAtWarden: true }).result;
  assert.deepEqual([idle.cause, idle.gates, idle.hearts, idle.strikes, idle.freed], ["thrown", RUN.stretches, 0, 0, null]);
  assert.ok(runSum(idle.kept) > 0, "the road's shards come home");
  assert.equal(idle.kept.kek, 0, "no Warden's pay without the Warden's fall");
  // The full fight: every answer right, three strikes while it reels, and hearts left over count.
  const win = runner(seed).result;
  assert.equal(win.cause, "freed");
  assert.equal(win.hearts, RUN.hearts);
  assert.ok(win.score >= win.paces + RUN.strikes * RUN_POINTS.strike + RUN_POINTS.freed + RUN.hearts * RUN_POINTS.heart);
});

test("a careless runner is caught or thrown more often, and a late one less often than that", () => {
  let careless = 0, late = 0;
  for (let seed = 1; seed <= 30; seed++) {
    if (runner(seed * 0x85ebca6b >>> 0, { skip: 3 }).result.cause !== "freed") careless++;
    if (runner(seed * 0x85ebca6b >>> 0, { late: 1 }).result.cause !== "freed") late++;
  }
  assert.ok(careless >= 10, "a runner who misses every third obstacle often fails: " + careless + " of 30");
  assert.ok(late < careless, "a slightly late runner fails less often: " + late + " of 30");
});

test("a replay refuses presses that cannot have been made", () => {
  const seed = 0x2b1f7, { presses } = runner(seed);
  assert.equal(parseRun("5j0s"), null, "two presses on one tick");
  assert.equal(parseRun("5x"), null);
  assert.equal(parseRun(12), null);
  assert.deepEqual(parseRun(""), []);
  assert.deepEqual(parseRun("40j18s7d"), [[40, "j"], [58, "s"], [65, "d"]]);
  assert.equal(replayRun(seed, [[0, "j"], [3, "j"]]), null, "a jump in the air");
  assert.equal(replayRun(seed, [[0, "d"], [20, "d"]]), null, "a dash while resting");
  assert.equal(replayRun(seed, [...presses, [presses.at(-1)[0] + 9000, "j"]]), null, "a press after the end");
  assert.equal(replayRun(seed, []).cause, "caught");
});

function rift(world, who, options) {
  const round = who.act("game-start", { game: "run" }).games.round, { presses, result } = runner(round.seed, options);
  world.clock.tick += result.ticks * RUN.tickMs + 2000;
  return { round, moves: encodeRun(presses), result };
}

test("a run is replayed by the server, books the road and the Warden's pay, and the freed gotchi waits in the Guild yard", (t) => {
  const w = world(t), ada = w.join("Ada"), before = ada.state();
  assert.deepEqual(before.games.freed, []);
  const { round, moves, result } = rift(w, ada);
  assert.equal(round.game, "run");
  assert.ok(round.seed > 0, "the rift road is open: the browser plays it from its seed");
  const done = ada.act("game-finish", { round: round.id, moves }), last = done.games.last;
  assert.deepEqual([last.game, last.round, last.cause, last.freed, last.unpaid, last.record], ["run", round.id, "freed", result.freed, 0, true]);
  for (const kind of RUN_KINDS) assert.equal(done.alchemica[kind], before.alchemica[kind] + result.kept[kind] * SHARD_AMOUNT[kind]);
  assert.match(done.message, new RegExp("^Portal Run: \\+\\d+ FUD, .*\\+1 KEK\\. " + result.freed + " is free and goes to wait for you in the Guild yard\\.$"));
  assert.deepEqual(done.games.freed, [{ name: result.freed, day: "2026-11-21" }]);
  assert.equal(done.games.satchel.used, runSum(result.kept));
  assert.deepEqual([done.games.list[4].best, done.games.list[4].far, done.games.list[4].plays], [result.score, result.paces, 1]);
  assert.equal(done.balance, before.balance, "no QGOLD moves in a run");
  // A run that ends before the Warden still brings its shards home, but frees no one.
  const caught = rift(w, ada, { skip: 2 });
  const out = ada.act("game-finish", { round: caught.round.id, moves: caught.moves });
  assert.notEqual(out.games.last.cause, "freed");
  assert.equal(out.games.freed.length, 1);
  assert.equal(out.games.satchel.used, runSum(result.kept) + runSum(caught.result.kept));
  // The yard keeps the latest few.
  w.patch("ada", (p) => { p.freed = Array.from({ length: FREED_KEPT }, (_, i) => ({ name: CAGED[i % CAGED.length], day: "2026-11-20", round: "x" + i })); });
  const more = rift(w, ada), kept = ada.act("game-finish", { round: more.round.id, moves: more.moves }).games.freed;
  assert.equal(kept.length, FREED_KEPT);
  assert.deepEqual(kept.at(-1), { name: more.result.freed, day: "2026-11-21" });
});

test("a run cannot end sooner than its ticks take, and a tampered record is refused", (t) => {
  const w = world(t), ada = w.join("Ada");
  const round = ada.act("game-start", { game: "run" }).games.round, { presses, result } = runner(round.seed), text = encodeRun(presses);
  w.clock.tick += result.ticks * RUN.tickMs - CLOCK_SLACK_MS - 1000;
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: text }), /sooner than its clock allows/);
  w.clock.tick += 3000;
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: "0j1j" }), /does not match/);
  assert.throws(() => ada.act("game-finish", { round: round.id, moves: "5q" }), /cannot be read/);
  assert.equal(runSum(ada.state().alchemica), 0, "a refused run books nothing");
  assert.equal(ada.act("game-finish", { round: round.id, moves: text }).games.last.cause, "freed");
});
