// Portal Watch: a seeded tower defence of the Gotchiverse layer (pure and
// deterministic, shared by browser and server). One gotchi stands the night
// watch at the Great Portal: it raises towers beside the lane, hurls spirit
// bolts by hand and turns ten waves of Lickquidators away.
// The browser plays a round from a seed and records every order; the server
// replays the same seed with the same orders and books what the replay yields.
// Nothing here reads a clock or a random source, and every number is whole.

export const WATCH = Object.freeze({
  cols: 7,
  rows: 10,
  /** One step of the simulation. */
  tickMs: 50,
  /** Hearts of the Great Portal. */
  hearts: 10,
  waves: 10,
  /** The first wave comes after this many ticks unless it is called sooner; later waves after `restTicks`. */
  firstTicks: 800,
  restTicks: 200,
  /** The spirit bolt: ticks to recharge, its harm (and what every held wave adds to it), its reach and how long it slows (thousandths of a cell). */
  boltTicks: 50,
  boltDamage: 8,
  boltGrowth: 1,
  boltReach: 900,
  slowTicks: 36,
  /** A wave grows this many hundredths tougher than the one before. */
  growth: 19,
  topLevel: 3,
});
export const WATCH_KINDS = Object.freeze(["fud", "fomo", "alpha", "kek"]);
/** What the Guild lends for the watch. The chest never leaves the Portal: it only pays for towers. */
export const WATCH_CHEST = Object.freeze({ fud: 24, fomo: 14, alpha: 4, kek: 0 });

/**
 * The two tower families of the practice watch. A level's cost is paid from the
 * chest: FUD builds throwers, FOMO builds burners, ALPHA sharpens either and KEK crowns it.
 * `every` is ticks between shots; `reach` and `blast` are thousandths of a cell.
 */
export const TOWERS = Object.freeze({
  thrower: Object.freeze({
    name: "FUD Thrower",
    levels: Object.freeze([
      { cost: { fud: 12 }, damage: 5, every: 12, reach: 2200, blast: 0 },
      { cost: { fud: 16, alpha: 4 }, damage: 9, every: 11, reach: 2500, blast: 0 },
      { cost: { fud: 24, alpha: 8, kek: 2 }, damage: 16, every: 10, reach: 2800, blast: 0 },
    ]),
  }),
  burner: Object.freeze({
    name: "FOMO Burner",
    levels: Object.freeze([
      { cost: { fomo: 14 }, damage: 7, every: 28, reach: 1800, blast: 1100 },
      { cost: { fomo: 16, alpha: 5 }, damage: 12, every: 26, reach: 2000, blast: 1200 },
      { cost: { fomo: 24, alpha: 8, kek: 3 }, damage: 20, every: 24, reach: 2200, blast: 1350 },
    ]),
  }),
});
/** `pace` is thousandths of a cell a tick; `armour` is taken off every hit; `bite` is hearts lost when it reaches the Portal. */
export const FOES = Object.freeze({
  lickling: { name: "Lickling", hp: 10, pace: 52, armour: 0, bite: 1, points: 4 },
  lick: { name: "Lickquidator", hp: 32, pace: 40, armour: 0, bite: 1, points: 10 },
  runner: { name: "Longtongue", hp: 22, pace: 72, armour: 0, bite: 1, points: 12 },
  brute: { name: "Ironhide", hp: 120, pace: 27, armour: 4, bite: 2, points: 30 },
  king: { name: "Lickquidator King", hp: 800, pace: 20, armour: 2, bite: 10, points: 300 },
});
/** The ten waves: groups of [foe, count, ticks between two of them, ticks to wait after the group before]. */
export const WAVES = Object.freeze([
  [["lick", 6, 24, 0]],
  [["lick", 9, 18, 0]],
  [["lick", 6, 20, 0], ["runner", 5, 12, 30]],
  [["lickling", 14, 6, 0], ["lick", 6, 18, 20]],
  [["brute", 3, 40, 0], ["lick", 8, 16, 10]],
  [["runner", 10, 9, 0], ["lick", 8, 16, 20]],
  [["lickling", 20, 5, 0], ["brute", 4, 34, 10], ["runner", 6, 10, 10]],
  [["lick", 10, 12, 0], ["brute", 4, 30, 10], ["runner", 10, 8, 10]],
  [["brute", 7, 24, 0], ["lick", 14, 10, 0], ["lickling", 16, 5, 10]],
  [["lick", 10, 10, 0], ["runner", 10, 8, 10], ["king", 1, 0, 30], ["lickling", 18, 6, 20], ["brute", 4, 26, 10]],
]);
/** Shards a held wave pays, to take home. Tuning proposal, see docs/GOTCHIVERSE-GAMES.md. */
export const WAVE_PAY = Object.freeze([
  { fud: 2 }, { fud: 2 }, { fud: 2, fomo: 1 }, { fud: 2, fomo: 1 }, { fud: 2, fomo: 1, alpha: 1 },
  { fud: 2, fomo: 2 }, { fud: 2, fomo: 2, alpha: 1 }, { fud: 2, fomo: 2, alpha: 1 }, { fud: 2, fomo: 2, alpha: 2 }, { fud: 2, fomo: 2, alpha: 2, kek: 1 },
]);
/** What a held wave adds to the chest. */
const STIPEND = (wave) => ({ fud: 6, fomo: 4, alpha: 2, kek: wave >= 3 ? 1 : 0 });
/** KEK shards on top at dawn: two for a Portal never touched, one for a Portal with six hearts or more. */
export const dawnBonus = (hearts) => (hearts >= WATCH.hearts ? 2 : hearts >= 6 ? 1 : 0);

function hash(seed, a, b) {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const purse = () => ({ fud: 0, fomo: 0, alpha: 0, kek: 0 });
const add = (into, from, times = 1) => { for (const kind of WATCH_KINDS) into[kind] += (from[kind] ?? 0) * times; return into; };

/**
 * The ground of one seed: a lane that enters at the top, winds down in four
 * runs and ends at the Great Portal in the last row. Every other cell can carry a tower.
 */
export function createField(seed) {
  const lane = [];
  let col = 2 + (hash(seed, 1, 0) % 3), row = 0, left = (hash(seed, 2, 0) & 1) === 1;
  lane.push([col, row]);
  for (let run = 0; run < 4; run++) {
    lane.push([col, ++row]);
    const goal = left ? hash(seed, 3, run) % 2 : WATCH.cols - 1 - (hash(seed, 3, run) % 2);
    while (col !== goal) lane.push([(col += goal > col ? 1 : -1), row]);
    lane.push([col, ++row]);
    left = !left;
  }
  while (row < WATCH.rows - 1) lane.push([col, ++row]);
  const index = new Int16Array(WATCH.cols * WATCH.rows).fill(-1);
  lane.forEach(([c, r], i) => { index[r * WATCH.cols + c] = i; });
  return { seed, lane, end: (lane.length - 1) * 1000, index };
}
/** Where a point of the lane lies, in thousandths of a cell from the first cell's middle. */
export function spotAt(field, pos) {
  const i = Math.max(0, Math.min(field.lane.length - 2, Math.floor(pos / 1000))), f = pos - i * 1000, a = field.lane[i], b = field.lane[i + 1];
  return [a[0] * 1000 + (b[0] - a[0]) * f, a[1] * 1000 + (b[1] - a[1]) * f];
}
/** When each foe of a wave steps out of the rift: [ticks after the wave began, foe]. */
export function waveSchedule(wave) {
  const out = [];
  let at = 0;
  for (const [foe, count, gap, wait] of WAVES[wave - 1]) {
    at += wait;
    for (let i = 0; i < count; i++) { out.push([at, foe]); at += gap; }
  }
  return out;
}
const toughness = (wave) => 100 + WATCH.growth * (wave - 1);
/** What a banished foe leaves for the chest. */
export function spoilOf(seed, id, foe) {
  const roll = hash(seed ^ 0x6b1d, id, 5) % 100, extra = hash(seed ^ 0x2f83, id, 9) % 100, out = purse();
  if (foe === "lickling") { if (extra < 50) out[roll < 60 ? "fud" : "fomo"] = 1; }
  else if (foe === "lick") { out[roll < 60 ? "fud" : "fomo"] = 1; if (extra < 20) out.alpha = 1; }
  else if (foe === "runner") { out[roll < 50 ? "fud" : "fomo"] = 1; if (extra < 30) out.alpha = 1; }
  else if (foe === "brute") { out.fud = 2; out.fomo = 2; out.alpha = 1; if (extra < 40) out.kek = 1; }
  return out;
}

export function createRun(seed) {
  return {
    field: createField(seed), tick: 0, hearts: WATCH.hearts, chest: { ...WATCH_CHEST }, towers: new Map(), foes: [], serial: 0,
    /** Waves begun and waves held. Between waves the watch rests until `nextAt`. */
    wave: 0, held: 0, resting: true, nextAt: WATCH.firstTicks, waveAt: 0, queue: [],
    boltAt: 0, pay: purse(), points: 0, kills: 0, over: null,
  };
}
const levelOf = (tower) => TOWERS[tower.type].levels[tower.level - 1];
const affords = (chest, cost) => WATCH_KINDS.every((kind) => chest[kind] >= (cost[kind] ?? 0));
/** What dismissing a tower gives back: half of what it cost, kind by kind. */
export function refundOf(tower) {
  const out = purse();
  for (const kind of WATCH_KINDS) out[kind] = Math.floor(tower.spent[kind] / 2);
  return out;
}
/** The cost of the next thing an order would buy, or null when it buys nothing. */
export function costOf(run, order) {
  const [verb, n] = order;
  if (verb === "t" || verb === "b") return TOWERS[verb === "t" ? "thrower" : "burner"].levels[0].cost;
  const tower = verb === "u" ? run.towers.get(n) : null;
  return tower && tower.level < WATCH.topLevel ? TOWERS[tower.type].levels[tower.level].cost : null;
}

/**
 * May this order be given now? Orders: ["t", cell] raise a thrower, ["b", cell] raise a burner,
 * ["u", cell] sharpen a tower, ["s", cell] dismiss it, ["z", quarter] hurl a spirit bolt at a
 * point of the lane counted in quarter cells, ["n"] call the next wave.
 */
export function canOrder(run, order) {
  if (run.over || !Array.isArray(order)) return false;
  const [verb, n] = order;
  if (verb === "n") return run.resting && run.wave < WATCH.waves;
  if (!Number.isInteger(n) || n < 0) return false;
  if (verb === "z") return run.tick >= run.boltAt && n <= (run.field.lane.length - 1) * 4;
  if (n >= WATCH.cols * WATCH.rows || run.field.index[n] >= 0) return false;
  const tower = run.towers.get(n);
  if (verb === "t" || verb === "b") return !tower && affords(run.chest, costOf(run, order));
  if (verb === "u") return !!tower && tower.level < WATCH.topLevel && affords(run.chest, costOf(run, order));
  return verb === "s" && !!tower;
}

function hurt(run, foe, damage, events) {
  if (foe.hp <= 0) return;
  foe.hp -= Math.max(1, damage - FOES[foe.foe].armour);
  if (foe.hp > 0) return;
  const spoil = spoilOf(run.field.seed, foe.id, foe.foe);
  add(run.chest, spoil);
  run.points += FOES[foe.foe].points;
  run.kills++;
  events.push({ type: "kill", foe: foe.foe, at: spotAt(run.field, foe.pos), spoil });
}
/** The harm of a spirit bolt now: the gotchi grows bolder with every wave it has held. */
export const boltDamage = (run) => WATCH.boltDamage + WATCH.boltGrowth * run.held;
const within = (a, b, reach) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 <= reach * reach;

/**
 * Carries out one order on the coming tick. Returns what happened, for the browser
 * to show, or null (and changes nothing) when the order may not be given.
 */
export function order(run, command) {
  if (!canOrder(run, command)) return null;
  const [verb, n] = command, events = [];
  if (verb === "n") run.nextAt = run.tick;
  else if (verb === "z") {
    const at = spotAt(run.field, n * 250);
    run.boltAt = run.tick + WATCH.boltTicks;
    events.push({ type: "bolt", at });
    for (const foe of run.foes) {
      if (foe.hp <= 0 || !within(spotAt(run.field, foe.pos), at, WATCH.boltReach)) continue;
      foe.slow = WATCH.slowTicks;
      hurt(run, foe, boltDamage(run), events);
    }
  } else if (verb === "s") {
    add(run.chest, refundOf(run.towers.get(n)));
    run.towers.delete(n);
    events.push({ type: "dismiss", cell: n });
  } else {
    const cost = costOf(run, command);
    add(run.chest, cost, -1);
    let tower = run.towers.get(n);
    if (tower) tower.level++;
    else run.towers.set(n, (tower = { cell: n, type: verb === "t" ? "thrower" : "burner", level: 1, cool: 0, spent: purse(), at: [(n % WATCH.cols) * 1000, Math.floor(n / WATCH.cols) * 1000] }));
    add(tower.spent, cost);
    events.push({ type: verb === "u" ? "sharpen" : "raise", cell: n, tower: tower.type, level: tower.level });
  }
  return events;
}

/** One tick. Returns what happened: {type: "wave"|"leak"|"shot"|"kill"|"held"|"over", …}. */
export function step(run) {
  const events = [];
  if (run.over) return events;
  if (run.resting && run.tick >= run.nextAt) {
    run.wave++; run.resting = false; run.waveAt = run.tick; run.queue = waveSchedule(run.wave);
    events.push({ type: "wave", wave: run.wave });
  }
  while (run.queue.length && run.queue[0][0] <= run.tick - run.waveAt) {
    const foe = run.queue.shift()[1];
    run.foes.push({ id: run.serial++, foe, hp: Math.floor((FOES[foe].hp * toughness(run.wave)) / 100), max: Math.floor((FOES[foe].hp * toughness(run.wave)) / 100), pos: 0, slow: 0 });
  }
  for (const foe of run.foes) {
    const pace = FOES[foe.foe].pace;
    if (foe.slow > 0) { foe.slow--; foe.pos += pace >> 1; } else foe.pos += pace;
    if (foe.pos < run.field.end) continue;
    foe.hp = 0; foe.gone = true;
    run.hearts = Math.max(0, run.hearts - FOES[foe.foe].bite);
    events.push({ type: "leak", foe: foe.foe, hearts: run.hearts });
  }
  if (run.hearts === 0) run.over = "fallen";
  if (!run.over) {
    for (const tower of run.towers.values()) {
      if (tower.cool > 0) { tower.cool--; continue; }
      const level = levelOf(tower);
      // A tower aims at the foe nearest the Portal that it can reach.
      let aim = null, aimAt = null;
      for (const foe of run.foes) {
        if (foe.hp <= 0 || (aim && foe.pos <= aim.pos)) continue;
        const at = spotAt(run.field, foe.pos);
        if (within(at, tower.at, level.reach)) { aim = foe; aimAt = at; }
      }
      if (!aim) continue;
      tower.cool = level.every - 1;
      events.push({ type: "shot", cell: tower.cell, tower: tower.type, at: aimAt, blast: level.blast });
      if (!level.blast) hurt(run, aim, level.damage, events);
      else for (const foe of run.foes) if (foe.hp > 0 && within(spotAt(run.field, foe.pos), aimAt, level.blast)) hurt(run, foe, level.damage, events);
    }
  }
  run.foes = run.foes.filter((foe) => foe.hp > 0);
  if (!run.over && !run.resting && !run.queue.length && !run.foes.length) {
    run.held = run.wave;
    add(run.pay, WAVE_PAY[run.wave - 1]);
    add(run.chest, STIPEND(run.wave));
    run.points += 50;
    events.push({ type: "held", wave: run.wave, pay: WAVE_PAY[run.wave - 1] });
    if (run.wave === WATCH.waves) run.over = "dawn";
    else { run.resting = true; run.nextAt = run.tick + 1 + WATCH.restTicks; }
  }
  run.tick++;
  if (run.over) events.push({ type: "over", cause: run.over });
  return events;
}

/** Points for what the chest still holds at dawn: a watch that spent wisely scores higher. */
const thrift = (chest) => chest.fud + chest.fomo + chest.alpha * 2 + chest.kek * 5;
/**
 * What a finished watch is worth. Every held wave has paid its shards. At dawn the
 * Portal adds its bonus; if the Portal fell, the Lickquidators take half of the night's pay.
 */
export function resultOf(run) {
  const kept = purse(), lost = purse(), dawn = run.over === "dawn";
  for (const kind of WATCH_KINDS) {
    lost[kind] = dawn ? 0 : Math.floor(run.pay[kind] / 2);
    kept[kind] = run.pay[kind] - lost[kind];
  }
  if (dawn) kept.kek += dawnBonus(run.hearts);
  return { cause: run.over, waves: run.held, hearts: run.hearts, kills: run.kills, ticks: run.tick, score: run.points + (dawn ? run.hearts * 20 + thrift(run.chest) : 0), kept, lost };
}

/** Orders as text: for each the ticks since the one before, its letter and its number ("12t23.0b30.5n.40z57"). */
export function encodeOrders(orders) {
  let last = 0;
  return orders.map(([tick, verb, n]) => { const text = tick - last + verb + (verb === "n" ? "" : n); last = tick; return text; }).join(".");
}
/** The orders a text names as [tick, letter, number], or null when it is not such a text. */
export function parseOrders(text) {
  if (typeof text !== "string" || text.length > 30_000) return null;
  const orders = [];
  let tick = 0;
  for (const part of text ? text.split(".") : []) {
    const m = /^(\d{1,5})(?:([tbusz])(\d{1,3})|(n))$/.exec(part);
    if (!m) return null;
    tick += Number(m[1]);
    orders.push(m[4] ? [tick, "n"] : [tick, m[2], Number(m[3])]);
  }
  return orders;
}
/**
 * Plays a whole watch from its seed and orders. Null when an order cannot have
 * been given: out of order, unaffordable, on the lane, before the bolt recharged or after the end.
 */
export function replay(seed, orders) {
  const run = createRun(seed);
  let i = 0;
  while (!run.over) {
    while (i < orders.length && orders[i][0] === run.tick) if (!order(run, orders[i++].slice(1))) return null;
    if (i < orders.length && orders[i][0] < run.tick) return null;
    step(run);
  }
  return i < orders.length ? null : resultOf(run);
}
