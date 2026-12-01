// Gate Siege: the defence of one gate of the Great Portal in the Great Battle
// (docs/GOTCHIVERSE-BATTLE.md). Pure and deterministic, shared by browser and server,
// like Portal Watch (watch-game.mjs), whose spirit bolt and record format it keeps.
// The field is open ground between the rift and the Portal: the gotchi lays stones
// into a maze, raises towers of four families on them and turns twenty waves of
// Lickquidators away. Foes on foot always take the shortest way left open, and no
// stone may close the way for good; flyers cross straight over the maze.
// Towers are paid from the purse of the defence (the Guild's, the war chest's works
// and the spoils of the night) and, when that runs dry, from the defender's bank.
// Nothing here reads a clock or a random source, and every number is whole.

export const SIEGE = Object.freeze({
  cols: 9,
  rows: 13,
  tickMs: 50,
  /** Hearts of the Portal before the Wall adds its own. */
  hearts: 20,
  waves: 20,
  /** Ticks to build before the first wave unless it is called sooner. Every later wave comes `waveTicks` after the one before
   * began, whether or not that one is beaten, or sooner when the gotchi calls it once the wave before is out of the rift. */
  firstTicks: 600,
  waveTicks: 600,
  /** The spirit bolt: ticks to recharge, its harm and what every held wave adds, its reach, how long it slows. */
  boltTicks: 50,
  boltDamage: 10,
  boltGrowth: 2,
  boltReach: 1100,
  slowTicks: 36,
  /** A wave grows this many hundredths tougher than the one before. */
  growth: 8,
  topLevel: 3,
  /** A stone costs this, and dismissing one gives back `stoneBack`. */
  stone: Object.freeze({ fud: 1 }),
  stoneBack: Object.freeze({ fud: 0 }),
  /** The healer mends its neighbours every this many ticks, by a tenth of their strength, within this reach. */
  healTicks: 20,
  healReach: 1500,
});
export const SIEGE_KINDS = Object.freeze(["fud", "fomo", "alpha", "kek"]);
/** The longest a defence may run, in ticks: every wave waited for in full and then some. */
export const MAX_TICKS = 40_000;
/** What the Guild lends every defender, so that anyone can begin. */
export const GUILD_PURSE = Object.freeze({ fud: 20, fomo: 10, alpha: 0, kek: 0 });
/** The rift, where foes step out, and the Portal, where they bite: the middle of the first and the last row. */
export const RIFT = Math.floor(SIEGE.cols / 2);
export const PORTAL = (SIEGE.rows - 1) * SIEGE.cols + Math.floor(SIEGE.cols / 2);

/**
 * The four tower families. A tower stands on a stone. `every` is ticks between shots; `reach`
 * and `blast` are thousandths of a cell; `air` says whether it reaches a flyer; `slow` is
 * ticks a hit slows; `boost` (the Chime) is the hundredths it adds to the harm of towers on
 * the eight cells round it; `reveal` (the Prism) lets every tower see hidden foes within its `sight`.
 */
export const TOWERS = Object.freeze({
  thrower: Object.freeze({
    name: "FUD Thrower", letter: "t", air: true,
    levels: Object.freeze([
      { cost: { fud: 10 }, damage: 6, every: 12, reach: 1600, blast: 0 },
      { cost: { fud: 14, alpha: 3 }, damage: 11, every: 11, reach: 1800, blast: 0 },
      { cost: { fud: 22, alpha: 6, kek: 1 }, damage: 19, every: 10, reach: 2000, blast: 0 },
    ]),
  }),
  burner: Object.freeze({
    name: "FOMO Burner", letter: "b", air: false,
    levels: Object.freeze([
      { cost: { fomo: 12 }, damage: 8, every: 28, reach: 1500, blast: 1000 },
      { cost: { fomo: 14, alpha: 4 }, damage: 14, every: 26, reach: 1600, blast: 1100 },
      { cost: { fomo: 22, alpha: 6, kek: 2 }, damage: 24, every: 24, reach: 1700, blast: 1200 },
    ]),
  }),
  prism: Object.freeze({
    name: "ALPHA Prism", letter: "p", air: true, reveal: true,
    levels: Object.freeze([
      { cost: { alpha: 6 }, damage: 3, every: 6, reach: 1600, blast: 0, slow: 10, sight: 3000 },
      { cost: { alpha: 8, fomo: 4 }, damage: 5, every: 6, reach: 1800, blast: 0, slow: 12, sight: 3400 },
      { cost: { alpha: 12, fomo: 6, kek: 1 }, damage: 8, every: 5, reach: 2000, blast: 0, slow: 14, sight: 3800 },
    ]),
  }),
  chime: Object.freeze({
    name: "KEK Chime", letter: "c", air: false,
    levels: Object.freeze([
      { cost: { kek: 2 }, damage: 0, every: 0, reach: 0, blast: 0, boost: 20 },
      { cost: { kek: 3, alpha: 3 }, damage: 0, every: 0, reach: 0, blast: 0, boost: 35 },
      { cost: { kek: 5, alpha: 5 }, damage: 0, every: 0, reach: 0, blast: 0, boost: 50 },
    ]),
  }),
});
const BY_LETTER = Object.freeze(Object.fromEntries(Object.entries(TOWERS).map(([type, t]) => [t.letter, type])));
/** The most the Chimes round a tower may add to its harm, in hundredths. */
export const BOOST_CAP = 100;

/**
 * The foes and their traits. `pace` is thousandths of a cell a tick; `armour` is taken off
 * every hit; `bite` is hearts lost when it reaches the Portal; `fly` crosses over the maze;
 * `hidden` is seen only in a Prism's reach; `heals` mends its neighbours; `splits` falls apart
 * into that many foes of `into`.
 */
export const FOES = Object.freeze({
  lickling: { name: "Lickling", hp: 10, pace: 78, armour: 0, bite: 1, points: 4 },
  lick: { name: "Lickquidator", hp: 30, pace: 60, armour: 0, bite: 1, points: 10 },
  runner: { name: "Longtongue", hp: 20, pace: 100, armour: 0, bite: 1, points: 12 },
  brute: { name: "Ironhide", hp: 110, pace: 40, armour: 4, bite: 2, points: 30 },
  flyer: { name: "Gulpwing", hp: 26, pace: 60, armour: 0, bite: 1, points: 14, fly: true },
  hidden: { name: "Murklick", hp: 34, pace: 56, armour: 0, bite: 1, points: 16, hidden: true },
  healer: { name: "Slobbermend", hp: 44, pace: 48, armour: 1, bite: 1, points: 20, heals: true },
  splitter: { name: "Splitmaw", hp: 50, pace: 50, armour: 1, bite: 2, points: 18, splits: 2, into: "lickling" },
  king: { name: "Lickquidator King", hp: 900, pace: 28, armour: 3, bite: 10, points: 400 },
});
/** The twenty waves: groups of [foe, count, ticks between two of them, ticks to wait before the group]. */
export const WAVES = Object.freeze([
  [["lick", 8, 24, 0]],
  [["lick", 8, 20, 0], ["lickling", 8, 10, 20]],
  [["runner", 8, 14, 0], ["lick", 6, 20, 20]],
  [["lick", 10, 16, 0], ["brute", 2, 40, 20]],
  [["flyer", 6, 20, 0], ["lick", 8, 16, 20]],
  [["lickling", 20, 6, 0], ["runner", 6, 12, 20]],
  [["hidden", 6, 20, 0], ["lick", 8, 16, 20]],
  [["brute", 4, 34, 0], ["healer", 2, 30, 10], ["lick", 10, 14, 20]],
  [["splitter", 6, 24, 0], ["runner", 8, 12, 20]],
  [["flyer", 8, 16, 0], ["brute", 3, 30, 20], ["healer", 2, 30, 10], ["lick", 10, 14, 20]],
  [["hidden", 10, 16, 0], ["runner", 10, 10, 20]],
  [["splitter", 8, 20, 0], ["brute", 4, 30, 20], ["lickling", 16, 6, 20]],
  [["flyer", 12, 14, 0], ["lick", 14, 12, 20]],
  [["brute", 6, 28, 0], ["healer", 4, 24, 10], ["hidden", 6, 18, 20]],
  [["runner", 20, 8, 0], ["splitter", 6, 22, 20]],
  [["flyer", 10, 14, 0], ["hidden", 10, 14, 20], ["healer", 3, 26, 10]],
  [["brute", 8, 24, 0], ["splitter", 8, 20, 20], ["lickling", 20, 5, 20]],
  [["lick", 20, 10, 0], ["runner", 12, 8, 20], ["flyer", 10, 12, 20], ["healer", 4, 24, 10]],
  [["brute", 10, 22, 0], ["hidden", 10, 14, 20], ["splitter", 8, 18, 20], ["healer", 4, 22, 10]],
  [["lick", 12, 12, 0], ["flyer", 8, 14, 20], ["king", 1, 0, 30], ["brute", 6, 26, 20], ["healer", 4, 22, 10]],
]);
/** What a held wave adds to the purse of the defence. */
export const stipendOf = (wave) => ({ fud: 3, fomo: 2, alpha: wave % 2 === 0 ? 1 : 0, kek: wave % 5 === 0 ? 1 : 0 });

function hash(seed, a, b) {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const purse = () => ({ fud: 0, fomo: 0, alpha: 0, kek: 0 });
const add = (into, from, times = 1) => { for (const kind of SIEGE_KINDS) into[kind] += (from?.[kind] ?? 0) * times; return into; };
const clean = (value) => { const out = purse(); for (const kind of SIEGE_KINDS) out[kind] = Math.max(0, Math.floor(Number(value?.[kind]) || 0)); return out; };
const colOf = (cell) => cell % SIEGE.cols, rowOf = (cell) => Math.floor(cell / SIEGE.cols);
export const centreOf = (cell) => [colOf(cell) * 1000, rowOf(cell) * 1000];
const within = (a, b, reach) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 <= reach * reach;

/**
 * Steps from every open cell to the Portal along open cells (4 neighbours), or -1 where the
 * Portal cannot be reached. `blocked(cell)` names the cells a foe on foot cannot enter.
 */
export function distances(blocked) {
  const n = SIEGE.cols * SIEGE.rows, dist = new Int16Array(n).fill(-1), queue = [PORTAL];
  dist[PORTAL] = 0;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    for (const next of neighbours(cell)) {
      if (dist[next] >= 0 || blocked(next)) continue;
      dist[next] = dist[cell] + 1;
      queue.push(next);
    }
  }
  return dist;
}
/** The four neighbours of a cell, in the order a foe weighs them when two ways are equally short: down, left, right, up. */
export function neighbours(cell) {
  const c = colOf(cell), r = rowOf(cell), out = [];
  if (r < SIEGE.rows - 1) out.push(cell + SIEGE.cols);
  if (c > 0) out.push(cell - 1);
  if (c < SIEGE.cols - 1) out.push(cell + 1);
  if (r > 0) out.push(cell - SIEGE.cols);
  return out;
}
/** The cells a foe on foot walks from the rift to the Portal as the field stands now. */
export function pathOf(run) {
  const out = [RIFT];
  let cell = RIFT;
  while (cell !== PORTAL && out.length < SIEGE.cols * SIEGE.rows) {
    const next = stepFrom(run.dist, cell);
    if (next < 0) break;
    out.push((cell = next));
  }
  return out;
}
function stepFrom(dist, cell) {
  for (const next of neighbours(cell)) if (dist[next] >= 0 && dist[next] === dist[cell] - 1) return next;
  return -1;
}

/**
 * A defence from its seed and setup: `bank` is the defender's banked Alchemica that the
 * defence may spend, `bonus` what the works of the war chest give (`hearts`, `purse`,
 * `shield`), `practice` a round that spends no bank.
 */
export function createRun(seed, setup = {}) {
  const bonus = setup.bonus ?? {}, practice = !!setup.practice;
  const run = {
    seed: seed >>> 0, practice, tick: 0,
    hearts: SIEGE.hearts + Math.max(0, Math.floor(Number(bonus.hearts) || 0)),
    shield: Math.max(0, Math.floor(Number(bonus.shield) || 0)),
    purse: add({ ...GUILD_PURSE }, clean(bonus.purse)),
    bank: practice ? purse() : clean(setup.bank),
    fromBank: purse(),
    stones: new Set(), towers: new Map(), foes: [], serial: 0, dist: null,
    /** `left[w]`: foes of wave w still to come out of the rift or still on the field. `held` counts the waves weathered. */
    wave: 0, held: 0, resting: true, nextAt: SIEGE.firstTicks, waveAt: 0, queue: [], left: [0],
    boltAt: 0, points: 0, kills: 0, leaks: 0, over: null,
  };
  run.start = { hearts: run.hearts, shield: run.shield, purse: { ...run.purse }, bank: { ...run.bank } };
  run.dist = distances((cell) => run.stones.has(cell));
  return run;
}
const levelOf = (tower) => TOWERS[tower.type].levels[tower.level - 1];
/** Everything the defence can still pay: its purse and what it may take from the bank. */
export const fundsOf = (run) => add({ ...run.purse }, run.bank);
const affords = (run, cost) => { const all = fundsOf(run); return SIEGE_KINDS.every((kind) => all[kind] >= (cost[kind] ?? 0)); };
/** Pays a cost from the purse first, then from the bank; what the bank paid is counted. */
function pay(run, cost) {
  for (const kind of SIEGE_KINDS) {
    let due = cost[kind] ?? 0;
    const fromPurse = Math.min(due, run.purse[kind]);
    run.purse[kind] -= fromPurse; due -= fromPurse;
    run.bank[kind] -= due; run.fromBank[kind] += due;
  }
}
/** What dismissing a tower gives back to the purse: half of what it cost, kind by kind. The stone stays. */
export function refundOf(tower) {
  const out = purse();
  for (const kind of SIEGE_KINDS) out[kind] = Math.floor(tower.spent[kind] / 2);
  return out;
}
/** The cost of what an order would buy now, or null when it buys nothing. A tower on bare ground buys its stone too. */
export function costOf(run, command) {
  const [verb, n] = command;
  if (verb === "k") return { ...SIEGE.stone };
  const type = BY_LETTER[verb];
  if (type) return add(run.stones.has(n) ? purse() : { ...purse(), ...SIEGE.stone }, TOWERS[type].levels[0].cost);
  const tower = verb === "u" ? run.towers.get(n) : null;
  return tower && tower.level < SIEGE.topLevel ? { ...TOWERS[tower.type].levels[tower.level].cost } : null;
}
/** The cells a foe on foot stands in or walks into now: no stone may be laid there. */
function trodden(run) {
  const out = new Set();
  for (const foe of run.foes) if (!foe.fly && foe.hp > 0) { out.add(foe.from); out.add(foe.to); }
  return out;
}
/** Would a stone on this cell leave a way from the rift and from every foe on foot to the Portal? */
export function leavesWay(run, cell) {
  const dist = distances((c) => c === cell || run.stones.has(c));
  if (dist[RIFT] < 0) return false;
  return run.foes.every((foe) => foe.fly || foe.hp <= 0 || dist[foe.to] >= 0);
}
/** Why an order may not be given now, or "" when it may. */
export function refusal(run, command) {
  if (run.over || !Array.isArray(command)) return "over";
  const [verb, n] = command;
  if (verb === "n") return run.resting && run.wave < SIEGE.waves ? "" : "busy";
  if (!Number.isInteger(n) || n < 0 || n >= SIEGE.cols * SIEGE.rows) return "cell";
  if (verb === "z") return run.tick >= run.boltAt ? "" : "bolt";
  if (n === RIFT || n === PORTAL) return "cell";
  const tower = run.towers.get(n);
  if (verb === "u") return !tower ? "cell" : tower.level >= SIEGE.topLevel ? "top" : affords(run, costOf(run, command)) ? "" : "funds";
  if (verb === "s") return run.stones.has(n) ? "" : "cell";
  if (verb !== "k" && !BY_LETTER[verb]) return "verb";
  if (tower || (verb === "k" && run.stones.has(n))) return "taken";
  if (!run.stones.has(n)) {
    if (trodden(run).has(n)) return "trodden";
    if (!leavesWay(run, n)) return "closes";
  }
  return affords(run, costOf(run, command)) ? "" : "funds";
}
/** May this order be given now? Orders: ["k", cell] lay a stone, ["t"|"b"|"p"|"c", cell] raise a tower (on a stone, or a stone and a tower), ["u", cell] sharpen it, ["s", cell] dismiss a tower (the stone stays) or a bare stone, ["z", cell] hurl a spirit bolt, ["n"] call the next wave. */
export const canOrder = (run, command) => refusal(run, command) === "";

function hurt(run, foe, damage, events) {
  if (foe.hp <= 0) return;
  foe.hp -= Math.max(1, damage - FOES[foe.foe].armour);
  if (foe.hp > 0) return;
  const kind = FOES[foe.foe], spoil = spoilOf(run.seed, foe.id, foe.foe);
  add(run.purse, spoil);
  run.points += kind.points;
  run.kills++;
  events.push({ type: "kill", foe: foe.foe, at: [foe.x, foe.z], spoil });
  // A Splitmaw falls apart into Licklings where it fell, which walk on where it was going.
  if (kind.splits) { for (let i = 0; i < kind.splits; i++) run.foes.push(spawn(run, kind.into, foe)); run.left[foe.wave] += kind.splits; }
  run.left[foe.wave]--;
}
/** What a banished foe leaves for the purse. */
export function spoilOf(seed, id, foe) {
  const roll = hash(seed ^ 0x6b1d, id, 5) % 100, extra = hash(seed ^ 0x2f83, id, 9) % 100, out = purse();
  if (foe === "lickling") { if (extra < 20) out[roll < 60 ? "fud" : "fomo"] = 1; }
  else if (foe === "lick" || foe === "flyer" || foe === "hidden" || foe === "runner") { if (extra < 50) out[roll < 55 ? "fud" : "fomo"] = 1; if (extra < 8) out.alpha = 1; }
  else if (foe === "healer" || foe === "splitter") { out[roll < 50 ? "fud" : "fomo"] = 1; if (extra < 25) out.alpha = 1; }
  else if (foe === "brute") { out.fud = 1; out.fomo = 1; if (extra < 30) out.alpha = 1; if (extra < 10) out.kek = 1; }
  else if (foe === "king") { out.fud = 10; out.fomo = 10; out.alpha = 5; out.kek = 2; }
  return out;
}
/** The harm of a spirit bolt now: the gotchi grows bolder with every wave it has held. */
export const boltDamage = (run) => SIEGE.boltDamage + SIEGE.boltGrowth * run.held;
const toughness = (wave) => 100 + SIEGE.growth * (wave - 1);
function spawn(run, foe, parent, wave = parent.wave) {
  const kind = FOES[foe], max = Math.floor((kind.hp * toughness(wave)) / 100);
  const [x, z] = parent ? [parent.x, parent.z] : centreOf(RIFT);
  return {
    id: run.serial++, foe, wave, hp: max, max, x, z, from: parent ? parent.from : RIFT, to: parent ? parent.to : RIFT,
    slow: 0, fly: !!kind.fly, hidden: !!kind.hidden, seen: false, mendAt: SIEGE.healTicks,
  };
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
/** How far a foe still has to go, in thousandths of a cell: the measure towers aim by. */
export function leftOf(run, foe) {
  const [px, pz] = centreOf(PORTAL);
  if (foe.fly) return Math.abs(px - foe.x) + Math.abs(pz - foe.z);
  const [tx, tz] = centreOf(foe.to), d = run.dist[foe.to];
  return (d < 0 ? 99 : d) * 1000 + Math.abs(tx - foe.x) + Math.abs(tz - foe.z);
}
/** What the Chimes round a cell add to a tower there, in hundredths. */
export function boostAt(run, cell) {
  let boost = 0;
  const c = colOf(cell), r = rowOf(cell);
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const cc = c + dc, rr = r + dr;
    if (cc < 0 || rr < 0 || cc >= SIEGE.cols || rr >= SIEGE.rows) continue;
    const t = run.towers.get(rr * SIEGE.cols + cc);
    if (t?.type === "chime") boost += levelOf(t).boost;
  }
  return Math.min(BOOST_CAP, boost);
}

/** Carries out one order on the coming tick. Returns what happened, or null (and changes nothing) when it may not be given. */
export function order(run, command) {
  if (!canOrder(run, command)) return null;
  const [verb, n] = command, events = [];
  if (verb === "n") run.nextAt = run.tick;
  else if (verb === "z") {
    const at = centreOf(n);
    run.boltAt = run.tick + SIEGE.boltTicks;
    events.push({ type: "bolt", at, cell: n });
    for (const foe of [...run.foes]) {
      if (foe.hp <= 0 || !within([foe.x, foe.z], at, SIEGE.boltReach)) continue;
      foe.slow = Math.max(foe.slow, SIEGE.slowTicks);
      hurt(run, foe, boltDamage(run), events);
    }
    run.foes = run.foes.filter((foe) => foe.hp > 0);
  } else if (verb === "s") {
    const tower = run.towers.get(n);
    if (tower) {
      add(run.purse, refundOf(tower));
      run.towers.delete(n);
      events.push({ type: "dismiss", cell: n, tower: tower.type });
    } else {
      run.stones.delete(n);
      add(run.purse, SIEGE.stoneBack);
      run.dist = distances((cell) => run.stones.has(cell));
      events.push({ type: "unstone", cell: n });
    }
  } else {
    const cost = costOf(run, command);
    pay(run, cost);
    if (!run.stones.has(n)) {
      run.stones.add(n);
      run.dist = distances((cell) => run.stones.has(cell));
      events.push({ type: "stone", cell: n });
    }
    if (verb === "k") return events;
    let tower = run.towers.get(n);
    if (tower) tower.level++;
    else run.towers.set(n, (tower = { cell: n, type: BY_LETTER[verb], level: 1, cool: 0, spent: purse(), at: centreOf(n) }));
    // A tower keeps count of what it cost beyond its stone, for the refund.
    add(tower.spent, verb === "u" ? cost : TOWERS[tower.type].levels[0].cost);
    events.push({ type: verb === "u" ? "sharpen" : "raise", cell: n, tower: tower.type, level: tower.level });
  }
  return events;
}

function move(run, foe) {
  let budget = FOES[foe.foe].pace;
  if (foe.slow > 0) { foe.slow--; budget >>= 1; }
  if (foe.fly) {
    const [px, pz] = centreOf(PORTAL);
    // A flyer crosses straight to the Portal, first along the rows, then across.
    const dz = Math.min(budget, pz - foe.z); foe.z += dz; budget -= dz;
    const dx = Math.sign(px - foe.x) * Math.min(budget, Math.abs(px - foe.x)); foe.x += dx;
    return foe.x === px && foe.z === pz;
  }
  while (budget > 0) {
    const [tx, tz] = centreOf(foe.to), d = Math.abs(tx - foe.x) + Math.abs(tz - foe.z);
    if (d > budget) {
      foe.x += Math.sign(tx - foe.x) * budget; foe.z += Math.sign(tz - foe.z) * budget;
      return false;
    }
    foe.x = tx; foe.z = tz; budget -= d;
    if (foe.to === PORTAL) return true;
    const next = stepFrom(run.dist, foe.to);
    foe.from = foe.to;
    if (next < 0) return false;
    foe.to = next;
  }
  return false;
}

/** One tick. Returns what happened: {type: "wave"|"leak"|"shield"|"shot"|"kill"|"held"|"over", …}. */
export function step(run) {
  const events = [];
  if (run.over) return events;
  if (run.wave < SIEGE.waves && run.tick >= run.nextAt) {
    const wave = ++run.wave, schedule = waveSchedule(wave);
    run.resting = false; run.waveAt = run.tick; run.left[wave] = schedule.length;
    run.nextAt = wave < SIEGE.waves ? run.tick + SIEGE.waveTicks : MAX_TICKS;
    for (const [after, foe] of schedule) run.queue.push([run.tick + after, foe, wave]);
    run.queue.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    events.push({ type: "wave", wave });
  }
  while (run.queue.length && run.queue[0][0] <= run.tick) { const [, foe, wave] = run.queue.shift(); run.foes.push(spawn(run, foe, null, wave)); }
  run.resting = !run.queue.length;
  for (const foe of run.foes) {
    if (foe.hp <= 0 || !move(run, foe)) continue;
    foe.hp = 0;
    run.leaks++;
    run.left[foe.wave]--;
    if (run.shield > 0) { run.shield--; events.push({ type: "shield", foe: foe.foe, shield: run.shield }); continue; }
    run.hearts = Math.max(0, run.hearts - FOES[foe.foe].bite);
    events.push({ type: "leak", foe: foe.foe, hearts: run.hearts });
  }
  if (run.hearts === 0) run.over = "fallen";
  if (!run.over) {
    // A Prism shows every hidden foe in its reach to all the towers.
    const prisms = [...run.towers.values()].filter((t) => TOWERS[t.type].reveal);
    for (const foe of run.foes) if (foe.hidden) foe.seen = prisms.some((t) => within([foe.x, foe.z], t.at, levelOf(t).sight));
    for (const foe of run.foes) {
      if (foe.hp <= 0 || !FOES[foe.foe].heals || --foe.mendAt > 0) continue;
      foe.mendAt = SIEGE.healTicks;
      for (const other of run.foes) {
        if (other === foe || other.hp <= 0 || other.hp >= other.max || !within([foe.x, foe.z], [other.x, other.z], SIEGE.healReach)) continue;
        other.hp = Math.min(other.max, other.hp + Math.max(1, Math.floor(other.max / 10)));
      }
    }
    for (const tower of run.towers.values()) {
      const family = TOWERS[tower.type], level = levelOf(tower);
      if (!level.every) continue;
      if (tower.cool > 0) { tower.cool--; continue; }
      // A tower aims at the foe it can reach and see that is nearest the Portal.
      let aim = null, least = Infinity;
      for (const foe of run.foes) {
        if (foe.hp <= 0 || (foe.fly && !family.air) || (foe.hidden && !foe.seen) || !within([foe.x, foe.z], tower.at, level.reach)) continue;
        const left = leftOf(run, foe);
        if (left < least) { least = left; aim = foe; }
      }
      if (!aim) continue;
      tower.cool = level.every - 1;
      const damage = Math.floor((level.damage * (100 + boostAt(run, tower.cell))) / 100), at = [aim.x, aim.z];
      events.push({ type: "shot", cell: tower.cell, tower: tower.type, at, blast: level.blast });
      if (level.slow) aim.slow = Math.max(aim.slow, level.slow);
      if (!level.blast) hurt(run, aim, damage, events);
      else for (const foe of [...run.foes]) if (foe.hp > 0 && !foe.fly && (!foe.hidden || foe.seen) && within([foe.x, foe.z], at, level.blast)) hurt(run, foe, damage, events);
    }
  }
  run.foes = run.foes.filter((foe) => foe.hp > 0);
  // A wave is weathered once none of its foes is left, banished or through; each pays its stipend.
  while (!run.over && run.held < run.wave && run.left[run.held + 1] === 0) {
    const wave = ++run.held, stipend = stipendOf(wave);
    add(run.purse, stipend);
    run.points += 50;
    events.push({ type: "held", wave, stipend });
    if (wave === SIEGE.waves) run.over = "dawn";
  }
  run.tick++;
  if (run.over) events.push({ type: "over", cause: run.over });
  return events;
}

/**
 * What a finished defence is worth: waves held, hearts left, what the bank paid (the
 * defender's contribution in Alchemica) and the score. The purse never goes home: it is the Portal's.
 */
export function resultOf(run) {
  const dawn = run.over === "dawn";
  return {
    cause: run.over, held: dawn, waves: run.held, hearts: run.hearts, kills: run.kills, leaks: run.leaks, ticks: run.tick,
    score: run.points + (dawn ? run.hearts * 20 : 0), fromBank: { ...run.fromBank }, practice: run.practice,
    kept: purse(),
  };
}

/** Orders as text: for each the ticks since the one before, its letter and its number ("12k23.0t30.5n.40z57"). */
export function encodeOrders(orders) {
  let last = 0;
  return orders.map(([tick, verb, n]) => { const text = tick - last + verb + (verb === "n" ? "" : n); last = tick; return text; }).join(".");
}
/** The orders a text names as [tick, letter, number], or null when it is not such a text. */
export function parseOrders(text) {
  if (typeof text !== "string" || text.length > 60_000) return null;
  const orders = [];
  let tick = 0;
  for (const part of text ? text.split(".") : []) {
    const m = /^(\d{1,5})(?:([kbtpcusz])(\d{1,3})|(n))$/.exec(part);
    if (!m) return null;
    tick += Number(m[1]);
    orders.push(m[4] ? [tick, "n"] : [tick, m[2], Number(m[3])]);
  }
  return orders;
}
/**
 * Plays a whole defence from its seed, setup and orders. Null when an order cannot have
 * been given (out of order, unaffordable, closing the way, before the bolt recharged, after the end).
 */
export function replay(seed, orders, setup) {
  const run = createRun(seed, setup);
  let i = 0;
  while (!run.over && run.tick < MAX_TICKS) {
    while (i < orders.length && orders[i][0] === run.tick) if (!order(run, orders[i++].slice(1))) return null;
    if (i < orders.length && orders[i][0] < run.tick) return null;
    step(run);
  }
  if (i < orders.length || !run.over) return null;
  return resultOf(run);
}
