// Crystal Hunt: a seeded quarry of the Gotchiverse layer (pure and
// deterministic, shared by browser and server). Under a six-by-six patch of the
// old Guild quarry sleep five veins of Alchemica crystal. A gotchi with a
// lantern of ten digs reads the glow of the earth, rings its two chimes
// and digs the crystals out. A calm game for a thinking head: nothing chases
// the digger and nothing dug is ever lost.
// Unlike the other Guild games the quarry is hidden. The server keeps the seed
// and answers every dig, so the browser never holds more than it has uncovered;
// the seed is shown only once the hunt is over. Every number here is whole.

export const HUNT = Object.freeze({
  /** Cells on a side of the quarry. */
  size: 6,
  /** Digs the lantern holds at the start. Every vein dug whole pours one dig back in. */
  oil: 10,
  /** Chimes of the hunt. A chime costs no oil and tells which of nine cells hold crystal. */
  chimes: 2,
  /** Boulders that lie open from the start and cannot be dug. */
  rocks: 4,
  /** No hunt can hold more actions than this (15 digs, two chimes and the climb out fit easily). */
  maxActions: 40,
});
export const HUNT_KINDS = Object.freeze(["fud", "fomo", "alpha", "kek"]);
/** The five veins of every quarry, all straight, none touching another along a side. */
export const VEINS = Object.freeze([
  Object.freeze({ kind: "fud", length: 3 }),
  Object.freeze({ kind: "fomo", length: 3 }),
  Object.freeze({ kind: "alpha", length: 2 }),
  Object.freeze({ kind: "fud", length: 2 }),
  Object.freeze({ kind: "kek", length: 1 }),
]);
/** Points of the hunt. `clear` and `oil` (each dig still in the lantern) are earned only by a quarry dug clean. Tuning proposal. */
export const HUNT_POINTS = Object.freeze({ fud: 10, fomo: 15, alpha: 25, kek: 60, vein: 30, relic: 50, clear: 100, oil: 10 });
/** What a quarry may hide besides crystal: one lost thing, somebody's keepsake. */
export const RELICS = Object.freeze([
  "a tarnished Portal key", "a spirit locket", "a brass pocket compass", "a lucky ghost bell",
  "a worn Guild token", "a little aaltar candle", "a pair of lantern spectacles", "a carved FUD charm",
]);

function hash(seed, a, b) {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const purse = () => ({ fud: 0, fomo: 0, alpha: 0, kek: 0 });
const CELLS = HUNT.size * HUNT.size;
const colOf = (cell) => cell % HUNT.size, rowOf = (cell) => Math.floor(cell / HUNT.size);
/** The cells beside a cell: along the sides only, or all eight around it. */
export function around(cell, corners = true) {
  const out = [], c = colOf(cell), r = rowOf(cell);
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if ((!dr && !dc) || (!corners && dr && dc)) continue;
    const cc = c + dc, rr = r + dr;
    if (cc >= 0 && rr >= 0 && cc < HUNT.size && rr < HUNT.size) out.push(rr * HUNT.size + cc);
  }
  return out;
}

function tryQuarry(seed, salt) {
  const rock = new Uint8Array(CELLS), vein = new Int8Array(CELLS).fill(-1);
  for (let placed = 0, tries = 0; placed < HUNT.rocks && tries < 64; tries++) {
    const cell = hash(seed ^ 0x0c0b, salt, tries) % CELLS;
    if (!rock[cell]) { rock[cell] = 1; placed++; }
  }
  for (let v = 0; v < VEINS.length; v++) {
    const length = VEINS[v].length;
    let laid = false;
    for (let tries = 0; tries < 96 && !laid; tries++) {
      const roll = hash(seed ^ 0x51ed, salt * 31 + v, tries), across = (roll & 1) === 1, first = (roll >>> 1) % CELLS;
      if (across ? colOf(first) + length > HUNT.size : rowOf(first) + length > HUNT.size) continue;
      const run = Array.from({ length }, (_, i) => first + (across ? i : i * HUNT.size));
      if (run.some((cell) => rock[cell] || vein[cell] >= 0 || around(cell, false).some((next) => vein[next] >= 0))) continue;
      for (const cell of run) vein[cell] = v;
      laid = true;
    }
    if (!laid) return null;
  }
  const earth = [];
  for (let cell = 0; cell < CELLS; cell++) if (!rock[cell] && vein[cell] < 0) earth.push(cell);
  const relic = earth[hash(seed ^ 0x7e11c, salt, 1) % earth.length];
  return { seed, rock, vein, relic, relicName: RELICS[hash(seed ^ 0x7e11c, salt, 2) % RELICS.length], crystals: VEINS.reduce((sum, v) => sum + v.length, 0) };
}
/** The quarry of one seed: boulders, the five veins (by cell, -1 for earth or rock) and where the lost thing lies. */
export function createQuarry(seed) {
  for (let salt = 0; salt < 64; salt++) {
    const quarry = tryQuarry(seed, salt);
    if (quarry) return quarry;
  }
  // Never needed for any seed tried (see the tests), kept so no seed can leave the Guild without a quarry.
  return tryQuarry(0x5eed, 0);
}
/** How many of the eight cells around a cell hold crystal. */
export const glowAt = (quarry, cell) => around(cell).filter((next) => quarry.vein[next] >= 0).length;
/** Whether the lost thing lies in one of the eight cells around a cell. */
export const glintAt = (quarry, cell) => around(cell).includes(quarry.relic);

export function createHunt(seed) {
  return {
    quarry: createQuarry(seed), oil: HUNT.oil, chimes: HUNT.chimes, dug: new Uint8Array(CELLS), heard: new Uint8Array(CELLS),
    veinDug: VEINS.map(() => 0), found: purse(), bonus: purse(), crystals: 0, veins: 0, relic: false, points: 0, actions: 0, over: null,
  };
}
/** Whether an action can be taken now: ["d", cell] digs, ["c", cell] rings a chime over the nine cells around it, ["x"] climbs out. */
export function canAct(hunt, action) {
  if (hunt.over || hunt.actions >= HUNT.maxActions) return false;
  const [verb, cell] = action;
  if (verb === "x") return true;
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS) return false;
  if (verb === "d") return hunt.oil > 0 && !hunt.dug[cell] && !hunt.quarry.rock[cell];
  if (verb === "c") return hunt.chimes > 0;
  return false;
}
/** Takes one action and tells what came of it; null when it cannot be taken. */
export function act(hunt, action) {
  if (!canAct(hunt, action)) return null;
  const [verb, cell] = action, q = hunt.quarry, events = [];
  hunt.actions++;
  if (verb === "x") hunt.over = "out";
  else if (verb === "c") {
    hunt.chimes--;
    const nine = [cell, ...around(cell)].sort((a, b) => a - b);
    for (const next of nine) hunt.heard[next] = 1;
    events.push({ type: "chime", cell, sings: nine.filter((next) => q.vein[next] >= 0 && !hunt.dug[next]) });
  } else {
    hunt.oil--;
    hunt.dug[cell] = 1;
    const v = q.vein[cell];
    if (v >= 0) {
      const { kind, length } = VEINS[v];
      hunt.found[kind]++;
      hunt.crystals++;
      hunt.veinDug[v]++;
      hunt.points += HUNT_POINTS[kind];
      const whole = hunt.veinDug[v] === length;
      if (whole) {
        hunt.veins++;
        hunt.oil++;
        hunt.points += HUNT_POINTS.vein;
        if (length > 1) hunt.bonus[kind]++;
      }
      events.push({ type: "crystal", cell, kind, vein: v, whole });
      if (hunt.crystals === q.crystals) hunt.over = "clear";
    } else {
      const glow = glowAt(q, cell), glint = glintAt(q, cell), relic = cell === q.relic;
      if (relic) { hunt.relic = true; hunt.points += HUNT_POINTS.relic; }
      events.push(relic ? { type: "relic", cell, glow, glint, name: q.relicName } : { type: "earth", cell, glow, glint });
    }
    if (!hunt.over && hunt.oil <= 0) hunt.over = "dry";
  }
  if (hunt.over) events.push({ type: "over", cause: hunt.over });
  return events;
}
/** The shards a hunt brings home so far: every crystal, a shard more for every vein of two or three dug whole, ALPHA for the lost thing and KEK for a quarry dug clean. */
export function keptOf(hunt) {
  const kept = purse();
  for (const kind of HUNT_KINDS) kept[kind] = hunt.found[kind] + hunt.bonus[kind];
  if (hunt.relic) kept.alpha++;
  if (hunt.over === "clear") kept.kek++;
  return kept;
}
/** What a finished hunt is worth. Nothing dug is lost, however the hunt ends. */
export function resultOf(hunt) {
  const clear = hunt.over === "clear";
  return {
    cause: hunt.over, crystals: hunt.crystals, veins: hunt.veins, relic: hunt.relic ? hunt.quarry.relicName : null, oil: hunt.oil, ticks: hunt.actions,
    score: hunt.points + (clear ? HUNT_POINTS.clear + hunt.oil * HUNT_POINTS.oil : 0), kept: keptOf(hunt), seed: hunt.quarry.seed,
  };
}
/**
 * What the digger may see of a hunt: boulders, every dug cell with what it held,
 * which unturned cells a chime heard singing, the lantern and the chimes. Never the seed while the hunt goes on.
 */
export function faceOf(hunt) {
  const q = hunt.quarry, cells = [];
  for (let cell = 0; cell < CELLS; cell++) {
    if (q.rock[cell]) cells.push({ rock: true });
    else if (hunt.dug[cell]) {
      const v = q.vein[cell];
      if (v >= 0) cells.push({ dug: "crystal", kind: VEINS[v].kind, vein: v });
      else cells.push({ dug: cell === q.relic ? "relic" : "earth", glow: glowAt(q, cell), glint: glintAt(q, cell) });
    } else cells.push(hunt.heard[cell] ? { sings: q.vein[cell] >= 0 } : {});
  }
  return {
    cells, oil: hunt.oil, chimes: hunt.chimes, crystals: hunt.crystals, left: q.crystals - hunt.crystals, actions: hunt.actions,
    whole: VEINS.map((v, i) => hunt.veinDug[i] === v.length), kept: keptOf(hunt), relic: hunt.relic ? q.relicName : null, score: hunt.points,
  };
}

/** Actions as text: "d14" digs cell 14, "c20" rings a chime over cell 20, "x" climbs out ("c20.d14.d15.x"). */
export function encodeHunt(actions) {
  return actions.map(([verb, cell]) => (verb === "x" ? "x" : verb + cell)).join(".");
}
/** The actions a text names, or null when it is not such a text. */
export function parseHunt(text) {
  if (typeof text !== "string" || text.length > HUNT.maxActions * 4) return null;
  const actions = [];
  for (const part of text ? text.split(".") : []) {
    const m = /^(?:([dc])(\d{1,2})|(x))$/.exec(part);
    if (!m) return null;
    actions.push(m[3] ? ["x"] : [m[1], Number(m[2])]);
  }
  return actions.length <= HUNT.maxActions ? actions : null;
}
/** Plays a hunt from its seed and actions; null when one of them cannot have been taken. */
export function replayHunt(seed, actions) {
  const hunt = createHunt(seed);
  for (const action of actions) if (!act(hunt, action)) return null;
  return hunt;
}
/** Plays a whole hunt from its seed and actions: its result once it is over, null when it cannot have been played or is not over yet. */
export function replay(seed, actions) {
  const hunt = replayHunt(seed, actions);
  return hunt?.over ? resultOf(hunt) : null;
}
