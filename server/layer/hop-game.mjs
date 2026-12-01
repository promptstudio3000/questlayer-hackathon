// Alchemica Hop: a seeded hopping game of the Gotchiverse layer (pure and
// deterministic, shared by browser and server). A gotchi hops up a haunted
// field, gathers Alchemica shards and keeps ahead of the Lickquidator tide.
// The browser plays a round from a seed and records every hop; the server
// replays the same seed with the same hops and books what the replay yields.
// Nothing here reads a clock or a random source: a round is its seed and its hops.

export const HOP = Object.freeze({
  cols: 7,
  /** One step of the simulation. */
  tickMs: 50,
  /** A round ends at dawn: 90 seconds. */
  maxTicks: 1800,
  /** Ticks between two hops. */
  moveTicks: 3,
  hearts: 3,
  /** Ticks without harm after a hit. */
  graceTicks: 24,
  /** A portal gate stands on every twentieth row and makes the carried shards safe. */
  gateEvery: 20,
  startCol: 3,
  /** The tide in thousandths of a row: where it starts, its pace per tick and how the pace grows. */
  tideStart: -5000,
  tideBase: 20,
  tideRamp: 60,
  /** Rows after which the field no longer grows harder. */
  hardRow: 120,
});
export const HOP_KINDS = Object.freeze(["fud", "fomo", "alpha", "kek"]);
/** Alchemica booked for one shard brought home. Tuning proposal, see docs/GOTCHIVERSE-GAMES.md. */
export const HOP_AMOUNT = Object.freeze({ fud: 2, fomo: 2, alpha: 1, kek: 1 });
/** Score of one shard; a row is worth one point. */
export const HOP_POINTS = Object.freeze({ fud: 1, fomo: 2, alpha: 4, kek: 10 });
export const HOP_MOVES = Object.freeze(["f", "l", "r"]);

function hash(seed, a, b) {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const purse = () => ({ fud: 0, fomo: 0, alpha: 0, kek: 0 });
const SPAN = 2 * (HOP.cols - 1);

/**
 * The field of one seed. A hidden lane wanders at most one column per row and is
 * always free of thorns on the row it stands on and the column it moves to, so a
 * careful gotchi can pass every thorn row. Lickquidators must be waited out.
 */
export function createCourse(seed) {
  const lane = [HOP.startCol, HOP.startCol], rows = new Map();
  const laneAt = (n) => {
    while (lane.length <= n) {
      const i = lane.length - 1, step = (hash(seed ^ 0x1a2e, i, 7) % 3) - 1;
      lane.push(Math.max(0, Math.min(HOP.cols - 1, lane[i] + step)));
    }
    return lane[n];
  };
  const build = (n) => {
    const row = { n, kind: "calm", thorns: 0, shards: Array(HOP.cols).fill(null), licks: [] };
    if (n < 2) return { ...row, kind: "start" };
    if (n % HOP.gateEvery === 0) return { ...row, kind: "gate" };
    const level = Math.min(100, Math.floor((n * 100) / HOP.hardRow));
    // The first rows and the row behind every gate are a breather.
    if (n >= 5 && n % HOP.gateEvery !== 1) {
      const roll = hash(seed ^ 0x51ed, n, 1) % 100, prowl = 26 + Math.floor((level * 22) / 100);
      row.kind = roll < prowl ? "prowl" : roll < prowl + 44 ? "thorn" : "calm";
    }
    if (row.kind === "thorn") {
      const density = 22 + Math.floor((level * 26) / 100), here = laneAt(n), next = laneAt(n + 1);
      for (let c = 0; c < HOP.cols; c++) if (c !== here && c !== next && hash(seed ^ 0x7407, n, c) % 100 < density) row.thorns |= 1 << c;
    }
    if (row.kind === "prowl") {
      const h = hash(seed ^ 0x11c4, n, 3), period = 14 - Math.floor((level * 7) / 100) + (h % 4), phase = (h >>> 4) % SPAN;
      row.licks.push({ period, phase });
      // Deeper in, a second Lickquidator walks the same row from the far side.
      if ((h >>> 12) % 100 < Math.floor((level * 60) / 100)) row.licks.push({ period, phase: (phase + HOP.cols - 1) % SPAN });
    }
    const chance = row.kind === "calm" ? 24 : row.kind === "thorn" ? 16 : 12;
    for (let c = 0; c < HOP.cols; c++) {
      if ((row.thorns >> c) & 1 || hash(seed ^ 0x5a4d, n, c) % 100 >= chance) continue;
      const pick = hash(seed ^ 0x3c91, n, c) % 100;
      row.shards[c] = pick < 55 ? "fud" : pick < 82 ? "fomo" : pick < 96 ? "alpha" : "kek";
    }
    return row;
  };
  const row = (n) => {
    let found = rows.get(n);
    if (!found) rows.set(n, (found = build(n)));
    return found;
  };
  return { seed, laneAt, row };
}

/** Column a Lickquidator stands on at a tick: it paces the row from wall to wall. */
export function lickCol(lick, tick) {
  const i = (Math.floor(tick / lick.period) + lick.phase) % SPAN;
  return i < HOP.cols ? i : SPAN - i;
}
/** The same pace as a smooth position for drawing; it rounds to `lickCol`. */
export function lickGlide(lick, tick) {
  const u = (((tick / lick.period + lick.phase - 0.5) % SPAN) + SPAN) % SPAN;
  return u < HOP.cols - 1 ? u : SPAN - u;
}
/** Does harm wait on this cell at this tick? */
export function harmAt(course, n, col, tick) {
  const row = course.row(n);
  return !!((row.thorns >> col) & 1) || row.licks.some((lick) => lickCol(lick, tick) === col);
}

export function createRun(seed) {
  return {
    course: createCourse(seed), tick: 0, row: 0, col: HOP.startCol, hearts: HOP.hearts, grace: 0, tide: HOP.tideStart, lastMove: -HOP.moveTicks,
    carried: purse(), safe: purse(), taken: new Set(), points: 0, gates: 0, over: null,
  };
}
/** May this hop be made on the coming tick? Walls and the pause between hops refuse it. */
export function canHop(run, move) {
  if (run.over || run.tick - run.lastMove < HOP.moveTicks) return false;
  return move === "f" || (move === "l" && run.col > 0) || (move === "r" && run.col < HOP.cols - 1);
}
/**
 * One tick. `move` is "f", "l", "r" or null and must pass `canHop`.
 * Returns what happened, for the browser to show: {type: "shard"|"gate"|"hit"|"over", …}.
 */
export function step(run, move = null) {
  const events = [];
  if (run.over) return events;
  if (move) {
    if (move === "f") run.row++; else run.col += move === "l" ? -1 : 1;
    run.lastMove = run.tick;
  }
  const row = run.course.row(run.row);
  if (row.kind === "gate" && run.row / HOP.gateEvery > run.gates) {
    run.gates = run.row / HOP.gateEvery;
    let saved = 0;
    for (const kind of HOP_KINDS) { saved += run.carried[kind]; run.safe[kind] += run.carried[kind]; run.carried[kind] = 0; }
    events.push({ type: "gate", gate: run.gates, saved });
  }
  const shard = row.shards[run.col], key = run.row * HOP.cols + run.col;
  if (shard && !run.taken.has(key)) {
    run.taken.add(key);
    run.carried[shard]++;
    run.points += HOP_POINTS[shard];
    events.push({ type: "shard", kind: shard, row: run.row, col: run.col });
  }
  if (run.grace > 0) run.grace--;
  else if (harmAt(run.course, run.row, run.col, run.tick)) {
    run.hearts--;
    run.grace = HOP.graceTicks;
    events.push({ type: "hit", hearts: run.hearts });
    if (run.hearts === 0) run.over = "hearts";
  }
  run.tide += HOP.tideBase + Math.floor(run.tick / HOP.tideRamp);
  if (!run.over && Math.floor(run.tide / 1000) >= run.row) run.over = "tide";
  run.tick++;
  if (!run.over && run.tick >= HOP.maxTicks) run.over = "dawn";
  if (run.over) events.push({ type: "over", cause: run.over });
  return events;
}
/**
 * What a finished round is worth. Shards behind a gate are safe. Of the shards
 * still carried, the Lickquidators take half unless the gotchi lasted until dawn.
 */
export function resultOf(run) {
  const kept = purse(), lost = purse();
  for (const kind of HOP_KINDS) {
    lost[kind] = run.over === "dawn" ? 0 : Math.floor(run.carried[kind] / 2);
    kept[kind] = run.safe[kind] + run.carried[kind] - lost[kind];
  }
  return { cause: run.over, rows: run.row, gates: run.gates, hearts: run.hearts, ticks: run.tick, score: run.row + run.points, kept, lost };
}

/** Hops as text: for each hop the ticks since the one before, then its letter ("0f3f12l"). */
export function encodeMoves(moves) {
  let out = "", last = 0;
  for (const [tick, move] of moves) { out += tick - last + move; last = tick; }
  return out;
}
/** The hops a text names, or null when it is not such a text. */
export function parseMoves(text) {
  if (typeof text !== "string" || text.length > 12_000 || !/^(\d{1,4}[flr])*$/.test(text)) return null;
  const moves = [];
  let tick = 0;
  for (const m of text.matchAll(/(\d{1,4})([flr])/g)) { tick += Number(m[1]); moves.push([tick, m[2]]); }
  return moves;
}
/**
 * Plays a whole round from its seed and hops. Null when the hops cannot have
 * been made: out of order, sooner than the pause allows, into a wall or after the end.
 */
export function replay(seed, moves) {
  const run = createRun(seed);
  let i = 0;
  while (!run.over) {
    let move = null;
    if (i < moves.length && moves[i][0] === run.tick) {
      move = moves[i++][1];
      if (!canHop(run, move)) return null;
    }
    step(run, move);
  }
  return i < moves.length ? null : resultOf(run);
}
