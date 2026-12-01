// Guild games of the Gotchiverse layer: small seeded games a gotchi plays for
// Alchemica. The server hands out a round (a seed), the browser plays it and
// sends back what the player did, and the server replays that before anything
// is booked. Crystal Hunt hides its board, so there the server keeps the seed and
// answers every dig itself ("game-dig"). Shards won here fill the same daily
// satchel as shards found in the land, so a game adds a way to gather, not a
// second allowance. What a game brings home lands in the pouch (gotchiverse-pouch.mjs),
// and a game begins only on safe ground, where no Lickquidator hunts. Nothing is
// ever taken from the wallet here, and no QGOLD moves in this module.
import { DAILY_FINDS } from "./gotchiverse-finds.mjs";
import { HOP, HOP_AMOUNT, parseMoves, replay as replayHop } from "./hop-game.mjs";
import { WATCH, parseOrders, replay as replayWatch } from "./watch-game.mjs";
import { DUEL, parseDuel, replay as replayDuel } from "./duel-game.mjs";
import { act as dig, encodeHunt, faceOf, parseHunt, replay as replayHunt, replayHunt as huntOf } from "./hunt-game.mjs";
import { RUN, parseRun, replay as replayRun } from "./run-game.mjs";
import { SIEGE, parseOrders as parseSiege, replay as replaySiege } from "./siege-game.mjs";
import { errandProgress } from "./gotchiverse-wild.mjs";
import { atRisk } from "./gotchiverse-pouch.mjs";

/** A round of Alchemica Hop must be brought home within this time of its start. */
export const ROUND_LIFE_MS = 15 * 60_000;
/** A replay may not end sooner than its ticks take; this much is forgiven for a hurried clock. */
export const CLOCK_SLACK_MS = 1500;
/** Alchemica booked for one shard brought home from any Guild game. Tuning proposal, see docs/GOTCHIVERSE-GAMES.md. */
export const SHARD_AMOUNT = HOP_AMOUNT;
export const GAMES = Object.freeze([
  { id: "hop", name: "Alchemica Hop", blurb: "Hop up the haunted field, gather shards and keep ahead of the Lickquidator tide." },
  { id: "watch", name: "Portal Watch", blurb: "Stand the night watch at the Great Portal: raise towers, hurl spirit bolts and turn ten waves of Lickquidators away." },
  { id: "duel", name: "Aarena Duel", blurb: "Step into the Aarena and meet one rival, gotchi against gotchi. Every strike, guard, dodge and spell is your own." },
  { id: "hunt", name: "Crystal Hunt", blurb: "Read the glow of the old Guild quarry, ring your chimes and dig out the crystals that sleep there before your lantern runs dry." },
  { id: "run", name: "Portal Run", blurb: "Race the rift road with a wave of Lickquidators at your heels, then face the Warden and set a caged gotchi free." },
  { id: "siege", name: "Gate Siege", blurb: "Learn to hold a gate of the Great Portal: lay a maze of stones, raise towers on it and weather twenty waves. Practice pays nothing; the Great Battle is fought here." },
]);
/** Gotchis freed from the Warden's cage stay with the player, the newest last; this many are remembered. */
export const FREED_KEPT = 12;
/**
 * What the server needs to know of each game: how long a round stays open, how its record is read
 * and replayed, how fast its clock may run (`haste`: Portal Watch may be played at double pace),
 * which number of a result is "how far" the player came, and the words for a round begun and
 * for one that brought nothing home. `open` refuses a record the player's standing does not allow:
 * a rival of the Aarena answers only after the one before it was beaten. A `hidden` game is not
 * played in the browser from its seed: the server answers each step and settles the round itself.
 */
const RULES = {
  hop: { life: ROUND_LIFE_MS, tickMs: HOP.tickMs, haste: 1, parse: parseMoves, replay: replayHop, far: "rows", begun: "The field lies open before you.", empty: "The field kept its shards this time." },
  watch: { life: 40 * 60_000, tickMs: WATCH.tickMs, haste: 2, parse: parseOrders, replay: replayWatch, far: "waves", begun: "The Portal hums. The night watch is yours.", empty: "The night kept its shards this time." },
  duel: {
    life: 20 * 60_000, tickMs: DUEL.tickMs, haste: 1, parse: parseDuel, replay: replayDuel, far: "rank", begun: "The Aarena gate swings open.", empty: "The Aarena kept its shards this time.",
    open: (played, mine) => played.setup.rival <= mine.rank + 1,
  },
  // A hunt waits as long as a day for its digger; it is settled when it ends or when another round begins.
  hunt: { life: 24 * 60 * 60_000, tickMs: 0, haste: 1, parse: parseHunt, replay: replayHunt, far: "crystals", hidden: true, begun: "Your lantern is lit. The quarry waits below.", empty: "The quarry kept its crystals this time." },
  run: { life: ROUND_LIFE_MS, tickMs: RUN.tickMs, haste: 1, parse: parseRun, replay: replayRun, far: "paces", begun: "The rift road opens before you. Run!", empty: "The rift road kept its shards this time." },
  // Practice for the Great Battle: the Guild's purse only, never the bank, and no shards (gotchiverse-battle.mjs fights the real raid).
  siege: {
    life: 40 * 60_000, tickMs: SIEGE.tickMs, haste: 2, parse: parseSiege, replay: (seed, orders) => replaySiege(seed, orders, { practice: true }), far: "waves",
    begun: "The Guild opens its practice field before the Portal. Lay your stones.", empty: "A practice gate pays nothing, but the Guild has watched you learn.",
  },
};
// The most precious shards are booked first when the satchel has little room left.
const PRECIOUS = ["kek", "alpha", "fomo", "fud"];
const NAMES = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

const assert = (ok, message, status = 400) => { if (!ok) throw Object.assign(new Error(message), { status }); };
function hash(seed, a, b) {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const book = (p) => (p.games ??= { serial: 0, round: null, last: null });
/** A player's record in one game: the best score, how far they came (rows of the Hop, waves of the Watch, the rank beaten in the Aarena, crystals of one hunt, paces of the rift road) and rounds settled. */
const tally = (b, game) => (b[game] ??= { best: 0, [RULES[game].far]: 0, plays: 0 });
const live = (round, now) => (round && now - round.at <= RULES[round.game].life ? round : null);

/** What the games sheet shows: the games, the open round, the last result and the room left in today's satchel. */
export function gamesView(w, p, h, r, ctx) {
  const b = p.games, round = live(b?.round, ctx.now);
  const cap = DAILY_FINDS[ctx.tier] + (p.kit?.pockets ?? 0) * 40, used = p.finds?.day === ctx.day ? p.finds.count : 0;
  return {
    list: GAMES.map((g) => ({ ...g, best: b?.[g.id]?.best ?? 0, far: b?.[g.id]?.[RULES[g.id].far] ?? 0, plays: b?.[g.id]?.plays ?? 0 })),
    // A hidden board shows only what has been uncovered; its seed is told once the round is over.
    round: round ? { id: round.id, game: round.game, seed: RULES[round.game].hidden ? 0 : round.seed, endsAt: round.at + RULES[round.game].life, ...(RULES[round.game].hidden && { face: faceView(p, round) }) } : null,
    last: b?.last ?? null,
    satchel: { cap, used: Math.min(cap, used), left: Math.max(0, cap - used) },
    freed: (p.freed ?? []).map((f) => ({ name: f.name, day: f.day })),
    // Out where Lickquidators hunt, no game begins: the gotchi would stand still while they lick it.
    safe: !onHuntingGround(h, r, ctx),
  };
}

const onHuntingGround = (h, r, ctx) => !!r && !h.south && atRisk(h.seed, r.x, r.z, ctx.tier);
export const UNSAFE = "The Guild plays only where no Lickquidator hunts. Step back into Tier 1 land or a ward, then begin.";

/** The board of a hidden round as its player may see it, and whose lost thing it may hold. */
function faceView(p, round) {
  const errand = p.wild?.errand;
  return { ...faceOf(huntOf(round.seed, parseHunt(round.moves))), seeker: errand?.type === "relic" ? errand.name : null };
}

/** Books a replayed round: its shards into today's satchel, the player's record, and the words for it. */
function settle(p, b, round, result, ctx) {
  const rule = RULES[round.game], game = GAMES.find((g) => g.id === round.game);
  const gained = { fud: 0, fomo: 0, alpha: 0, kek: 0 };
  let unpaid = 0;
  for (const kind of PRECIOUS) {
    for (let i = 0; i < result.kept[kind]; i++) {
      if (unpaid || !ctx.room()) { unpaid++; continue; }
      p.alchemica[kind] += SHARD_AMOUNT[kind];
      gained[kind] += SHARD_AMOUNT[kind];
    }
  }
  const mine = tally(b, round.game), record = result.score > mine.best;
  mine.plays++;
  mine.best = Math.max(mine.best, result.score);
  mine[rule.far] = Math.max(mine[rule.far], result[rule.far]);
  // The lost thing of a quarry may be the very keepsake a dweller asked for.
  const errand = round.game === "hunt" && result.relic ? errandProgress(p, "relic") : null;
  // A gotchi set free from the Warden's cage stays with its rescuer (the world shows it at the Guild yard).
  if (round.game === "run" && result.freed) {
    p.freed = [...(p.freed ?? []), { name: result.freed, day: ctx.day, round: round.id }].slice(-FREED_KEPT);
  }
  b.last = { round: round.id, game: round.game, ...result, gained, unpaid, record, ...(errand && { errand: errand.message }) };
  b.round = null;
  const won = PRECIOUS.filter((kind) => gained[kind]).reverse().map((kind) => "+" + gained[kind] + " " + NAMES[kind]).join(", ");
  const said = won ? game.name + ": " + won + "." : unpaid ? "Your satchel hums with today’s Alchemica. The tide returns tomorrow." : rule.empty;
  const freed = round.game === "run" && result.freed ? " " + result.freed + " is free and goes to wait for you in the Guild yard." : "";
  return (errand ? said + " " + errand.message : said) + freed;
}
/** What one step of a hunt brought to light, in the quarry's own words. */
function spoken(events) {
  return events.map((e) => {
    if (e.type === "chime") return e.sings.length ? "The chime sings over " + plural(e.sings.length, "cell", "cells") + "." : "The chime hums and falls still. No crystal sleeps here.";
    if (e.type === "crystal") return "A " + NAMES[e.kind] + " crystal!" + (e.whole ? " The vein is whole, and oil for one more dig flows back into your lantern." : "");
    if (e.type === "relic") return "Your spade turns up " + e.name + "!";
    if (e.type === "earth") return (e.glow ? "The earth glows: " + plural(e.glow, "crystal sleeps", "crystals sleep") + " beside it." : "Cold earth. Nothing sleeps beside it.") + (e.glint ? " Something small glints close by." : "");
    return "";
  }).filter(Boolean).join(" ");
}

export function gameAction(w, p, h, r, cmd, a, ctx) {
  if (cmd === "game-start") {
    const game = GAMES.find((g) => g.id === a.game);
    assert(game, "No such game is played in the Guild yard.", 404);
    assert(!onHuntingGround(h, r, ctx), UNSAFE, 409);
    const b = book(p);
    // A hunt left in the quarry climbs out first, so nothing it dug is lost.
    let before = "";
    if (b.round && RULES[b.round.game].hidden && b.round.moves) {
      const result = replayHunt(b.round.seed, parseHunt(b.round.moves + ".x"));
      if (result) before = settle(p, b, b.round, result, ctx) + " ";
    }
    b.serial++;
    // An open game's seed is not a secret: the browser needs it to draw the board. It only has to differ from round to round.
    const open = hash(hash(h.seed ^ 0x9e37, b.serial, ctx.now % 0x7fffffff), Math.floor(ctx.now / 0x7fffffff), tally(b, game.id).plays);
    // A hidden board must not be guessed from what the browser sees (the world seed, the hour, the serial, the round id),
    // so its seed takes a random part, and its id carries another random value instead of the seed.
    const hidden = RULES[game.id].hidden ? globalThis.crypto.getRandomValues(new Uint32Array(2)) : null;
    const seed = hidden ? hash(open, hidden[0], b.serial) : open;
    b.round = { id: b.serial + "-" + (hidden ? hidden[1] : seed).toString(36), game: game.id, seed, at: ctx.now, ...(hidden && { moves: "" }) };
    return before + RULES[game.id].begun;
  }
  if (cmd === "game-dig") {
    const b = book(p), round = b.round;
    assert(round && a.round === round.id && RULES[round.game].hidden, "That hunt is already over.", 409);
    const step = parseHunt(typeof a.act === "string" ? a.act : "");
    assert(step && step.length === 1, "That is no way to dig.", 400);
    const hunt = huntOf(round.seed, parseHunt(round.moves)), events = hunt && dig(hunt, step[0]);
    assert(events, step[0][0] === "c" ? "Your chimes are rung for this hunt." : "That cell cannot be dug now.", 409);
    round.moves = round.moves ? round.moves + "." + encodeHunt(step) : encodeHunt(step);
    if (!hunt.over) return spoken(events);
    const words = spoken(events);
    return (words ? words + " " : "") + settle(p, b, round, replayHunt(round.seed, parseHunt(round.moves)), ctx);
  }
  if (cmd === "game-finish") {
    const b = book(p), round = b.round;
    assert(round && a.round === round.id, "That round is already settled.", 409);
    const rule = RULES[round.game];
    assert(!rule.hidden, "Climb out of the quarry to end the hunt.", 409);
    assert(ctx.now - round.at <= rule.life, "The field has faded with the hour. Begin a new round.", 409);
    const played = rule.parse(a.moves);
    assert(played, "The record of this round cannot be read.", 400);
    assert(!rule.open || rule.open(played, tally(b, round.game)), "That rival does not answer your challenge yet.", 409);
    const result = rule.replay(round.seed, played);
    assert(result, "The record of this round does not match its field.", 409);
    assert(ctx.now - round.at >= (result.ticks * rule.tickMs) / rule.haste - CLOCK_SLACK_MS, "That round ended sooner than its clock allows.", 409);
    return settle(p, b, round, result, ctx);
  }
  assert(false, "Unknown game action.");
}
