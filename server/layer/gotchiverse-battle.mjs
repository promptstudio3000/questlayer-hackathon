// The Great Battle of the Gotchiverse layer (docs/GOTCHIVERSE-BATTLE.md): once a week, at a
// fixed hour, a raid of Lickquidators falls on the Great Portal. Every explorer in the hall of
// the Portal may defend one gate in Gate Siege (siege-game.mjs) while the window is open; the
// server replays each defence. When the window closes the gates are counted: the Portal holds
// when at least half of them held. The fund of the defence, a tenth of the layer's daily share
// of the treasury's yield set aside before anything else is paid, then goes to the defenders by
// the square root of what they gave, the whole of it when the Portal holds and half of it when
// it falls; nothing is ever burned, the rest waits for the next raid. A fallen Portal leaves the
// wild beacons dark for a day.
//
// The war chest (w.defence, the Portal's tenth of every deposit, and gifts) raises three works
// for every defender of a raid: the Wall (FUD, hearts), the Watchtowers (FOMO and ALPHA, a
// larger purse) and the Shield (KEK, bites the Portal does not feel). QGOLD moves only through
// `source.credit`, with a receipt for every payout.
import { ALCHEMICA, ALCHEMICA_NAMES, ALCHEMICA_WEIGHT } from "./gotchiverse-finds.mjs";
import { atBank, bankedOf } from "./gotchiverse-pouch.mjs";
import { SIEGE, parseOrders, replay } from "./siege-game.mjs";

export const BATTLE = Object.freeze({
  zone: "Europe/Prague",
  /** Sunday (0) at 20:00 in the zone, for half an hour; a warning a day before. Tuning proposals. */
  weekday: 0,
  hour: 20,
  minute: 0,
  windowMs: 30 * 60_000,
  warnMs: 24 * 3600_000,
  /** A defence begun in the window may be finished this long after it closes. */
  graceMs: 20 * 60_000,
  /** How long the wild beacons stay dark after a fallen Portal. */
  darkMs: 24 * 3600_000,
  /** Hundredths of the layer's daily share set aside for the fund (approved plan: 10 %). */
  fundShare: 10,
  /** Points: a wave weathered, all twenty held; Alchemica counts by ALCHEMICA_WEIGHT. */
  wavePoints: 10,
  heldPoints: 50,
  /** A Portal that nobody defended falls (proposal; the owner decides). */
  undefendedFalls: true,
  /** Results remembered. */
  kept: 8,
});
/** The works of the war chest: what one level costs and what it gives every defender. */
export const WORKS = Object.freeze({
  wall: { name: "the Wall", cost: { fud: 25 }, max: 10 },
  towers: { name: "the Watchtowers", cost: { fomo: 20, alpha: 5 }, max: 5, purse: { fud: 6, fomo: 4, alpha: 1 } },
  shield: { name: "the Shield", cost: { kek: 10 }, max: 5 },
});
const zero = () => ({ fud: 0, fomo: 0, alpha: 0, kek: 0 });
/** What one level of each work costs and how high it goes, as the view sends it. */
const RULES = Object.freeze(Object.fromEntries(Object.entries(WORKS).map(([id, work]) => [id, { cost: { ...zero(), ...work.cost }, max: work.max }])));
const assert = (ok, message, status = 400) => { if (!ok) throw Object.assign(new Error(message), { status }); };
const spoken = (amounts) => ALCHEMICA.filter((k) => amounts[k]).map((k) => amounts[k] + " " + ALCHEMICA_NAMES[k]).join(", ");
export const weightOf = (amounts) => ALCHEMICA.reduce((n, k) => n + (amounts?.[k] ?? 0) * ALCHEMICA_WEIGHT[k], 0);

// ---- the clock of the raid -------------------------------------------------------

const wall = new Intl.DateTimeFormat("en-GB", { timeZone: BATTLE.zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
/** What the zone's clock shows at an instant, as the parts of a date. */
function local(t) {
  const v = Object.fromEntries(wall.formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  return { y: +v.year, m: +v.month - 1, d: +v.day, hh: +v.hour, mm: +v.minute, ss: +v.second };
}
const offsetAt = (t) => { const l = local(t); return Date.UTC(l.y, l.m, l.d, l.hh, l.mm, l.ss) - Math.floor(t / 1000) * 1000; };
/** The instant the zone's clock shows a wall time (a summer or winter hour is read as the zone keeps it). */
function instant(y, m, d, hh, mm) {
  const guess = Date.UTC(y, m, d, hh, mm);
  let t = guess - offsetAt(guess);
  const again = guess - offsetAt(t);
  if (again !== t) t = again;
  return t;
}
const keyOf = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
/** The raid of the week that a local date falls in, counted from its Sunday. */
function raidOfDate(y, m, d) {
  const dow = new Date(Date.UTC(y, m, d)).getUTCDay(), shift = (BATTLE.weekday - dow + 7) % 7;
  const day = new Date(Date.UTC(y, m, d + shift));
  return raidOn(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
}
function raidOn(y, m, d) {
  const start = instant(y, m, d, BATTLE.hour, BATTLE.minute);
  return { key: keyOf(y, m, d), start, end: start + BATTLE.windowMs, warn: start - BATTLE.warnMs };
}
const shiftRaid = (raid, weeks) => { const [y, m, d] = raid.key.split("-").map(Number); return raidOn(y, m - 1, d + 7 * weeks); };
/** The first raid by the fixed hour whose window has not closed at `now`. */
export function nextRaid(now) {
  const l = local(now), raid = raidOfDate(l.y, l.m, l.d);
  return raid.end > now ? raid : shiftRaid(raid, 1);
}
/** The latest raid by the fixed hour whose window has closed by `now`. */
export const lastRaid = (now) => shiftRaid(nextRaid(now), -1);

function book(w) {
  const b = (w.battle ??= { fund: 0, defences: {}, gifts: {}, works: {}, done: {}, order: [], early: null, closedUntil: 0, dark: false });
  w.defence ??= zero();
  return b;
}
/**
 * The raid an explorer can see now: the coming one by the fixed hour, unless it was already
 * fought (brought forward with "Summon the raid now"), or brought forward and open now.
 */
export function raidFor(w, now) {
  const b = book(w);
  let raid = nextRaid(now);
  while (b.done[raid.key]) raid = shiftRaid(raid, 1);
  if (b.early?.key === raid.key) return { ...raid, start: b.early.start, end: b.early.end, warn: b.early.start, early: true };
  return raid;
}
const phaseOf = (raid, now) => (now >= raid.start && now < raid.end ? "open" : now >= raid.warn && now < raid.start ? "warning" : now >= raid.end ? "over" : "calm");

// ---- the fund and the works -----------------------------------------------------------

/** What the fund takes of a day's share before coins, treasures, the offering pot and rain. */
export const fundShareOf = (total) => Math.floor((Math.max(0, total) * BATTLE.fundShare) / 100);
/** Called once for every day the layer's budget is laid out. */
export function fundBattle(w, amount) {
  if (amount > 0) book(w).fund += amount;
}
/** The levels the war chest can raise now, what they cost and what they give each defender. */
export function worksOf(chest) {
  const c = { ...zero(), ...(chest ?? {}) };
  const levels = {
    wall: Math.min(WORKS.wall.max, Math.floor(c.fud / WORKS.wall.cost.fud)),
    towers: Math.min(WORKS.towers.max, Math.floor(c.fomo / WORKS.towers.cost.fomo), Math.floor(c.alpha / WORKS.towers.cost.alpha)),
    shield: Math.min(WORKS.shield.max, Math.floor(c.kek / WORKS.shield.cost.kek)),
  };
  const cost = zero();
  for (const [work, level] of Object.entries(levels)) for (const k of ALCHEMICA) cost[k] += (WORKS[work].cost[k] ?? 0) * level;
  const purse = zero();
  for (const k of ALCHEMICA) purse[k] = (WORKS.towers.purse[k] ?? 0) * levels.towers;
  return { levels, cost, bonus: { hearts: levels.wall, purse, shield: levels.shield } };
}

// ---- settling a raid ---------------------------------------------------------------

/** Points of one explorer in one raid: the defence and every gift of that week. */
function pointsOf(b, key, id) {
  const d = b.defences[key]?.[id];
  return (d?.finished ? d.waves * BATTLE.wavePoints + (d.held ? BATTLE.heldPoints : 0) + weightOf(d.fromBank) : 0) + weightOf(b.gifts[key]?.[id]);
}
/**
 * Counts the gates of a raid, pays the fund out by `source.credit` and remembers the result.
 * Every finished defence earns at least 1 QGOLD while the pot lasts; the rest goes by the square
 * root of points. What is not paid stays in the fund.
 */
export function settleRaid(w, raid, source, now) {
  const b = book(w);
  if (b.done[raid.key]) return b.done[raid.key];
  const gates = Object.entries(b.defences[raid.key] ?? {}).filter(([id]) => w.players[id]);
  const held = gates.filter(([, d]) => d.finished && d.held).length;
  const holds = gates.length ? held * 2 >= gates.length : !BATTLE.undefendedFalls;
  const pot = gates.length ? (holds ? b.fund : Math.floor(b.fund / 2)) : 0;
  const people = new Set([...gates.map(([id]) => id), ...Object.keys(b.gifts[raid.key] ?? {})]);
  const shares = [...people].filter((id) => w.players[id]).map((id) => ({ id, points: pointsOf(b, raid.key, id), defended: !!b.defences[raid.key]?.[id]?.finished }))
    .filter((s) => s.points > 0).sort((a, b2) => b2.points - a.points || (a.id < b2.id ? -1 : 1));
  const paid = {};
  let left = pot;
  // Everyone who defended to the end gets 1 QGOLD first; the rest of the pot goes by the root of points.
  for (const s of shares) if (s.defended && left > 0) { paid[s.id] = 1; left--; }
  const roots = shares.reduce((n, s) => n + Math.sqrt(s.points), 0), rest = left;
  if (roots > 0) for (const s of shares) {
    const more = Math.floor((rest * Math.sqrt(s.points)) / roots + 1e-9);
    if (more > 0) { paid[s.id] = (paid[s.id] ?? 0) + more; left -= more; }
  }
  const total = pot - left;
  b.fund -= total;
  for (const [id, amount] of Object.entries(paid)) {
    const receipt = "battle:" + raid.key + ":" + id;
    source.credit(w.players[id], amount, { id: receipt, source: "battle" });
    w.receipts.push({ id: receipt, player: id, amount, source: "battle", date: new Date(raid.end).toISOString().slice(0, 10), status: source.live ? "confirmed" : "confirmed locally" });
  }
  // The works stood for the raid: the war chest pays the levels it raised.
  const works = b.works[raid.key];
  if (works && gates.length) for (const k of ALCHEMICA) w.defence[k] = Math.max(0, (w.defence[k] ?? 0) - works.cost[k]);
  const result = {
    key: raid.key, at: raid.end, holds, gates: gates.length, held, pot, paid: total, rolled: b.fund,
    works: works?.levels ?? null, shares: Object.fromEntries(shares.map((s) => [s.id, { points: s.points, qgold: paid[s.id] ?? 0 }])),
  };
  b.done[raid.key] = result;
  b.order.push(raid.key);
  while (b.order.length > BATTLE.kept) {
    const old = b.order.shift();
    delete b.done[old]; delete b.defences[old]; delete b.gifts[old]; delete b.works[old];
  }
  if (b.early?.key === raid.key) b.early = null;
  if (!holds) b.closedUntil = Math.max(b.closedUntil, Math.max(raid.end, now) + BATTLE.darkMs);
  b.dark = now < b.closedUntil;
  return result;
}
/** Runs before any request: settles a raid whose window (and grace) has closed, and darkens or lights the beacons. */
export function settleBattle(w, now, source) {
  const b = book(w);
  // A raid whose window closed before the Great Battle came to this world is not counted.
  b.since ??= now;
  if (b.early && now >= b.early.end + BATTLE.graceMs) settleRaid(w, { ...b.early }, source, now);
  const last = lastRaid(now);
  if (now >= last.end + BATTLE.graceMs && last.end > b.since && !b.done[last.key] && !(b.early && b.early.key === last.key)) settleRaid(w, last, source, now);
  b.dark = now < b.closedUntil;
}
/** Are the wild beacons dark (the Portal fell)? Until when? */
export const beaconsDark = (w) => (w.battle?.dark ? w.battle.closedUntil : 0);
export const DARK_NOTE = "The beacons of the wild lie dark since the Great Portal fell. Only the way to the Court still answers.";

// ---- the view and the actions --------------------------------------------------------

/** The defence an explorer has begun and may still finish: until the grace after its window. */
const live = (w, p, now) => (p.siege && now <= p.siege.end + BATTLE.graceMs && !w.battle.done[p.siege.key] ? p.siege : null);
export function battleView(w, p, h, r, now, source) {
  const b = book(w), raid = raidFor(w, now), phase = phaseOf(raid, now), mine = b.defences[raid.key]?.[p.id] ?? null;
  const round = live(w, p, now), works = b.works[raid.key] ?? worksOf(w.defence);
  const last = b.order.length ? b.done[b.order.at(-1)] : null;
  return {
    phase, key: raid.key, start: raid.start, end: raid.end, warn: raid.warn, early: !!raid.early,
    fund: b.fund, chest: { ...zero(), ...w.defence }, works: { levels: works.levels, bonus: works.bonus, fixed: !!b.works[raid.key], rules: RULES },
    atHall: atBank(h, r), simulated: !source.live, canSummon: !source.live && phase !== "open" && !raid.early,
    mine: { defended: !!mine, finished: !!mine?.finished, waves: mine?.waves ?? 0, held: !!mine?.held, hearts: mine?.hearts ?? 0, score: mine?.score ?? 0, gifts: { ...zero(), ...(b.gifts[raid.key]?.[p.id] ?? {}) }, points: pointsOf(b, raid.key, p.id) },
    round: round ? { id: round.id, seed: round.seed, setup: round.setup, endsAt: round.end + BATTLE.graceMs } : null,
    last: last ? { key: last.key, at: last.at, holds: last.holds, gates: last.gates, held: last.held, pot: last.pot, paid: last.paid, rolled: last.rolled, mine: last.shares[p.id] ?? null, seen: p.battleSeen === last.key } : null,
    gate: p.lastGate ?? null,
    dark: beaconsDark(w),
  };
}
const CLOCK_SLACK_MS = 1500;
function hash(seed, a, b) {
  let x = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** battle-start, battle-finish {round, orders}, battle-give {kind, amount}, battle-summon, battle-seen {key}. */
export function battleAction(w, p, h, r, cmd, a, now, source) {
  const b = book(w);
  if (cmd === "battle-summon") {
    assert(!source.live, "Only a local world may call the raid before its hour.", 403);
    const raid = raidFor(w, now);
    assert(phaseOf(raid, now) !== "open" && !raid.early, "The raid is already upon the Portal.", 409);
    b.early = { key: raid.key, start: now, end: now + BATTLE.windowMs };
    return "Horns sound from the Lantern Arch! The Lickquidators come before their hour. Hurry to the hall of the Great Portal and hold your gate.";
  }
  if (cmd === "battle-seen") {
    p.battleSeen = String(a?.key ?? "");
    return "";
  }
  if (cmd === "battle-give") {
    assert(ALCHEMICA.includes(a?.kind), "Name the Alchemica you would give.", 400);
    const amount = Math.floor(Number(a?.amount));
    assert(amount > 0 && amount <= 100_000, "Give at least one.", 400);
    assert(atBank(h, r), "Gifts for the war chest are taken in the hall of the Great Portal.", 409);
    const banked = bankedOf(p)[a.kind];
    assert(banked >= amount, "Your bank holds only " + banked + " " + ALCHEMICA_NAMES[a.kind] + ".", 409);
    p.alchemica[a.kind] -= amount;
    p.banked[a.kind] -= amount;
    w.defence[a.kind] = (w.defence[a.kind] ?? 0) + amount;
    const raid = raidFor(w, now), mine = ((b.gifts[raid.key] ??= {})[p.id] ??= zero());
    mine[a.kind] += amount;
    return "The war chest takes " + amount + " " + ALCHEMICA_NAMES[a.kind] + " from your bank. The works of the Portal grow, and your name is written beside them.";
  }
  if (cmd === "battle-start") {
    const raid = raidFor(w, now);
    assert(phaseOf(raid, now) === "open", "The raid has not come yet. It falls on the Great Portal on " + spokenTime(raid.start) + ".", 409);
    assert(atBank(h, r), "Gates are held from the hall of the Great Portal. Hurry there through the Lantern Arch.", 409);
    const defences = (b.defences[raid.key] ??= {});
    assert(!defences[p.id], "You have already held a gate in this raid. Rest, and watch the others.", 409);
    // The works stand once the first gate is taken, and every defender of the raid has the same of them.
    const works = (b.works[raid.key] ??= worksOf(w.defence));
    const seed = hash(hash(h.seed ^ 0x5eed, now % 0x7fffffff, Math.floor(now / 0x7fffffff)), raid.start % 0x7fffffff, Object.keys(defences).length);
    p.siege = { key: raid.key, id: raid.key + ":" + seed.toString(36), seed, at: now, end: raid.end, early: !!raid.early, setup: { bank: bankedOf(p), bonus: works.bonus } };
    defences[p.id] = { at: now, finished: false };
    return "The Lickquidators pour out of the rift! Your gate is yours to hold.";
  }
  if (cmd === "battle-finish") {
    const round = live(w, p, now), defence = round && b.defences[round.key]?.[p.id];
    assert(round && defence && !defence.finished && a?.round === round.id, "That defence is already over.", 409);
    const orders = parseOrders(a.orders);
    assert(orders, "The record of this defence cannot be read.", 400);
    const result = replay(round.seed, orders, round.setup);
    assert(result, "The record of this defence does not match its field.", 409);
    assert(now - round.at >= (result.ticks * SIEGE.tickMs) / 2 - CLOCK_SLACK_MS, "That defence ended sooner than its clock allows.", 409);
    // What the towers took from the bank leaves it now; the bank may have shrunk since, so never below nothing.
    const spent = zero();
    for (const k of ALCHEMICA) {
      spent[k] = Math.min(result.fromBank[k], bankedOf(p)[k]);
      p.alchemica[k] -= spent[k];
      p.banked[k] -= spent[k];
    }
    Object.assign(defence, { finished: true, waves: result.waves, held: result.held, hearts: result.hearts, fromBank: spent, score: result.score });
    p.siege = null;
    p.lastGate = { key: round.key, id: round.id, waves: result.waves, held: result.held, hearts: result.hearts, score: result.score };
    const said = result.held
      ? "Your gate holds! " + result.hearts + " hearts of the Portal still beat after twenty waves."
      : "Your gate is broken after " + result.waves + " " + (result.waves === 1 ? "wave" : "waves") + ". The fight goes on at the other gates.";
    const paid = spoken(spent);
    let out = said + (paid ? " Your towers cost your bank " + paid + "." : "");
    // A raid brought forward in a local world is settled at once, so the whole week can be tried in one sitting.
    if (round.early) {
      const done = settleRaid(w, { key: round.key, start: round.at, end: round.end }, source, now);
      out += " " + verdict(done, p.id);
    }
    return out;
  }
  assert(false, "Unknown battle action.", 404);
}
/** The words for a settled raid, as one defender hears them. */
export function verdict(result, id) {
  const mine = result.shares[id]?.qgold ?? 0;
  const stood = result.held + " of " + result.gates + " " + (result.gates === 1 ? "gate" : "gates") + " stood";
  const head = result.holds ? "The Portal holds! " + stood + "." : result.gates ? "The Portal has fallen. " + stood + ", and the wild beacons go dark for a day." : "Nobody stood at the gates, and the Portal has fallen.";
  return head + (mine ? " The defence pays you " + mine + " QGOLD." : "");
}
const spokenTime = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: BATTLE.zone, weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t)) + " (" + BATTLE.zone.split("/")[1] + " time)";
