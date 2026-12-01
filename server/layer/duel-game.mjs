// Aarena Duel: a hand-played fight of two gotchis, one against one (pure and
// deterministic, shared by browser and server). Every blow, guard, dodge and
// spell is the player's own press: nothing here plays by itself but the rival.
// The browser fights a duel from a seed and records every change of the keys;
// the server replays the same seed with the same keys, lets the same rival
// answer them, and books what the replay yields.
// Nothing here reads a clock or a random source. Positions are whole
// thousandths of a pace; only + - * / and the square root touch them, so the
// browser and the server walk the same steps.

export const DUEL = Object.freeze({
  /** One step of the simulation. */
  tickMs: 50,
  /** A round lasts this long; then the gotchi with more of its health left takes it. */
  roundTicks: 1200,
  /** Rounds to win the duel. */
  toWin: 2,
  /** Ticks of the count before every round: nobody moves. */
  freeze: 30,
  /** The Aarena floor (nobody leaves it) and the safe ring on it, which closes as the round runs. */
  floor: 7200,
  ringStart: 6800,
  ringEnd: 2200,
  ringHold: 100,
  ringClosed: 900,
  /** Outside the ring the rift burns one health every so many ticks. */
  burnEvery: 4,
  /** How far apart a round begins, and how near two gotchis can stand. */
  apart: 5200,
  body: 900,
  hp: 100,
  /** Spirit (AP) in tenths: a hundred points, half of them at the start of a round. */
  ap: 1000,
  apStart: 500,
  /** The great spell answers only after this many ticks of a round. */
  ultAfter: 160,
});

/** The keys of one tick: a direction in the low four bits (0 none, 1 toward the rival, then by eighths: 3 into the view, 5 away, 7 out of the view) and these. */
export const KEY = Object.freeze({ strike: 16, block: 32, dodge: 64, spell: 128, ult: 256 });

/** Timings in ticks, reaches and steps in thousandths of a pace, harm in health. Tuning proposals, see docs/GOTCHIVERSE-GAMES.md. */
export const MOVE = Object.freeze({
  /** A press is remembered this long, so one made a moment early is not lost. */
  buffer: 5,
  strikeWind: 6, strikeRecover: 6, strikeRecoil: 13, strikeReach: 1750, strikeHarm: 8, strikePush: 300, hitStun: 5,
  /** A guard raised within the last ticks before the blow turns it (a counter), if it had rested this long. */
  counterStun: 18, guardRest: 8,
  /** Held past the strike, the blow becomes a charge: ripe after `chargeReady` ticks from the press, let fly by itself at `chargeMax`. */
  chargeReady: 14, chargeMax: 44, cancelRecover: 3,
  lungeLift: 3, lungeTicks: 5, lungeStep: 1000, lungeReach: 1450, lungeHarm: 18, lungePush: 1600, lungeStun: 8, breakStun: 16, lungeRecover: 5, lungeMiss: 14,
  dashTicks: 6, dashStep: 520,
  castRecover: 4, spellStun: 4, cutLock: 16,
  bleedTicks: 60, bleedEvery: 12,
  spinTicks: 16, spinStep: 400, spinEvery: 3, spinReach: 1900, spinHarm: 6, spinRecover: 12,
  novaStep: 500, novaBand: 600, novaHarm: 26, novaPush: 1500, novaStun: 6, novaRecover: 8,
});

/**
 * The two classes of the first Aarena. `speed`, `focus`, `dodge` and `power` are hundredths of the common
 * pace, of the common return of spirit, of the common rest between dodges and of a spell's harm;
 * `edge` is added to the harm of a strike and twice to that of a lunge.
 */
export const CLASSES = Object.freeze({
  ninja: Object.freeze({ name: "Ninja", gift: "Swift and sharp: walks faster, dodges again sooner and strikes harder.", speed: 118, focus: 100, dodge: 75, power: 100, edge: 1, spells: Object.freeze(["shuriken", "smoke"]), ult: "dance" }),
  mage: Object.freeze({ name: "Mage", gift: "Deep focus: spirit returns faster and spells bite harder, but its blows are light.", speed: 100, focus: 140, dodge: 100, power: 110, edge: -1, spells: Object.freeze(["bolt", "hex"]), ult: "nova" }),
});
export const CLASS_IDS = Object.freeze(["ninja", "mage"]);

/**
 * Spells: `cast` ticks of weaving (a strike cuts it short), `cost` in tenths of spirit, `cool` ticks of rest.
 * A spell flies straight at `speed`; one with `turn` leans after its mark; one with `lob` falls where the rival stood.
 */
export const SPELLS = Object.freeze({
  shuriken: Object.freeze({ name: "Shuriken", blurb: "A fast star that leaves a bleeding cut.", cast: 7, cost: 200, cool: 24, speed: 1100, radius: 650, harm: 7, life: 16, bleed: true }),
  smoke: Object.freeze({ name: "Smoke Bomb", blurb: "Falls where the rival stands and slows its feet.", cast: 10, cost: 280, cool: 36, lob: 9, radius: 1500, harm: 10, slow: 60 }),
  bolt: Object.freeze({ name: "Spirit Bolt", blurb: "A straight bolt of raw spirit. It hits hard.", cast: 12, cost: 300, cool: 30, speed: 800, radius: 700, harm: 14, life: 24 }),
  hex: Object.freeze({ name: "Hex Orb", blurb: "A slow orb that follows the rival and saps its blows.", cast: 12, cost: 300, cool: 44, speed: 420, radius: 800, harm: 7, life: 70, turn: 0.12, weak: 60 }),
});
/** The great spells, once a round. Only a dodge answers them. */
export const ULTS = Object.freeze({
  dance: Object.freeze({ name: "Shadow Dance", blurb: "A whirling chase that cuts whatever it reaches.", cast: 12 }),
  nova: Object.freeze({ name: "Portal Nova", blurb: "A ring of force that rolls across the whole floor.", cast: 18 }),
});

/** Boons offered between rounds: three of these, one to take. */
export const BOONS = Object.freeze({
  might: Object.freeze({ name: "Keen Spell", blurb: "Your spell hits a quarter harder." }),
  haste: Object.freeze({ name: "Quick Cast", blurb: "Your spell is woven sooner and rests less." }),
  well: Object.freeze({ name: "Deep Well", blurb: "Your spirit returns a third faster." }),
  hide: Object.freeze({ name: "Thick Hide", blurb: "Fifteen more health." }),
  feet: Object.freeze({ name: "Light Feet", blurb: "Dodging costs less and is ready sooner." }),
  hand: Object.freeze({ name: "Heavy Hand", blurb: "Strikes and lunges hit harder." }),
  wind: Object.freeze({ name: "Second Wind", blurb: "You slowly mend through the round." }),
  ward: Object.freeze({ name: "Stout Ward", blurb: "A guard returns double spirit and turns blows more easily." }),
});
export const BOON_IDS = Object.freeze(Object.keys(BOONS));

/**
 * The rivals of the practice yard, each sharper than the one before. `block`, `counter`, `cut`, `dodge` and
 * `punish` are chances to answer rightly; `learn` is added to `block` for every strike the rival has lately
 * seen (a gotchi that only strikes is soon read); `think` the ticks between its plans; `rest` its idle ticks between blows.
 */
export const RIVALS = Object.freeze([
  Object.freeze({ rank: 1, name: "Bramble", title: "the Novice", cls: "ninja", spell: "shuriken", skill: Object.freeze({ block: 0.25, learn: 0.08, counter: 0, cut: 0.15, dodge: 0.12, punish: 0.45, think: 16, rest: 12, bold: 0.55, guard: 0.1, lunge: 0, feint: 0, vary: 1, ult: false, cast: 0.35 }) }),
  Object.freeze({ rank: 2, name: "Wick", title: "the Adept", cls: "mage", spell: "bolt", skill: Object.freeze({ block: 0.4, learn: 0.15, counter: 0.15, cut: 0.5, dodge: 0.45, punish: 0.65, think: 11, rest: 9, bold: 0.6, guard: 0.2, lunge: 0.14, feint: 0.1, vary: 4, ult: true, cast: 0.7 }) }),
  Object.freeze({ rank: 3, name: "Ser Kekalot", title: "the Champion", cls: null, spell: null, skill: Object.freeze({ block: 0.65, learn: 0.1, counter: 0.35, cut: 0.8, dodge: 0.7, punish: 0.9, think: 8, rest: 4, bold: 0.7, guard: 0.2, lunge: 0.2, feint: 0.25, vary: 10, ult: true, cast: 0.8 }) }),
]);

export const DUEL_KINDS = Object.freeze(["fud", "fomo", "alpha", "kek"]);
/** Shards the Guild pays for a duel won, by the rank of the rival, and for one round taken in a duel lost. */
export const DUEL_PAY = Object.freeze([
  Object.freeze({ fud: 5, fomo: 3, alpha: 1, kek: 0 }),
  Object.freeze({ fud: 7, fomo: 5, alpha: 3, kek: 1 }),
  Object.freeze({ fud: 9, fomo: 7, alpha: 5, kek: 2 }),
]);
export const ROUND_PAY = Object.freeze({ fud: 2, fomo: 1, alpha: 0, kek: 0 });

const R = 0.7071;
const DIRS = [[0, 0], [1, 0], [R, R], [0, 1], [-R, R], [-1, 0], [-R, -R], [0, -1], [R, -R]];
const ASKS = ["strike", "dodge", "spell", "ult"];

function hash(seed, a, b) {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const chance = (seed, a, b) => hash(seed, a, b) / 4294967296;
const gapTo = (me, x, z) => Math.sqrt((me.x - x) * (me.x - x) + (me.z - z) * (me.z - z));
/** The unit step from one gotchi toward the other, and how far it is. */
function facing(me, op) {
  const dx = op.x - me.x, dz = op.z - me.z, d = Math.sqrt(dx * dx + dz * dz);
  return d > 0 ? [dx / d, dz / d, d] : [1, 0, 0];
}

/** The safe ring's radius at a tick of the round. */
export function ringAt(clock) {
  if (clock <= DUEL.ringHold) return DUEL.ringStart;
  if (clock >= DUEL.ringClosed) return DUEL.ringEnd;
  return Math.round(DUEL.ringStart - ((DUEL.ringStart - DUEL.ringEnd) * (clock - DUEL.ringHold)) / (DUEL.ringClosed - DUEL.ringHold));
}

/** What a gotchi of a class can do once its boons are counted. */
export function statsOf(cls, boons = []) {
  const c = CLASSES[cls], has = (id) => boons.includes(id);
  return {
    hp: DUEL.hp + (has("hide") ? 15 : 0),
    speed: Math.round((210 * c.speed) / 100),
    apTick: Math.round(((4 * c.focus) / 100) * (has("well") ? 1.3 : 1)),
    dodgeCool: Math.round(((26 * c.dodge) / 100) * (has("feet") ? 0.7 : 1)),
    dodgeCost: has("feet") ? 100 : 150,
    strike: MOVE.strikeHarm + c.edge + (has("hand") ? 2 : 0),
    lunge: MOVE.lungeHarm + c.edge * 2 + (has("hand") ? 4 : 0),
    power: c.power + (has("might") ? 25 : 0),
    castLess: has("haste") ? 2 : 0,
    cool: has("haste") ? 75 : 100,
    mend: has("wind") ? 50 : 0,
    blockGain: has("ward") ? 160 : 80,
    counter: has("ward") ? 5 : 3,
  };
}
/** A gotchi's spell as it stands now: ticks to weave, ticks of rest, harm and cost. */
export function spellOf(me) {
  const spell = SPELLS[me.spell];
  return { cast: spell.cast - me.stats.castLess, cool: Math.round((spell.cool * me.stats.cool) / 100), harm: Math.round((spell.harm * me.stats.power) / 100), cost: spell.cost };
}
export const spellReady = (run, me) => run.tick >= me.spellAt && me.ap >= SPELLS[me.spell].cost;
export const dodgeReady = (run, me) => run.tick >= me.dodgeAt && me.ap >= me.stats.dodgeCost;
export const ultReady = (run, me) => !me.ultUsed && run.clock >= DUEL.ultAfter;

function fighter(cls, spell, skill) {
  return {
    cls, spell, skill, boons: [], stats: statsOf(cls), x: 0, z: 0, hp: DUEL.hp, ap: DUEL.apStart,
    state: "idle", t: 0, since: 0, until: 0, act: 0, mask: 0, want: null,
    dodgeAt: 0, spellAt: 0, ultUsed: false, blockEnd: -99, sharp: false, dx: 0, dz: 0,
    bleedUntil: 0, bleedNext: 0, slowUntil: 0, weakUntil: 0, dealt: 0,
    mind: { plan: "bide", until: 0, side: 3, nextHit: 0, release: 0, heat: 0, heatAt: 0, seen: 0 },
  };
}
/** Who the rival of a rank is in this duel: the Champion takes its class from the seed. */
export function rivalOf(seed, rank) {
  const rival = RIVALS[rank - 1];
  if (!rival) return null;
  if (rival.cls) return rival;
  const cls = CLASS_IDS[hash(seed, 41, rank) & 1];
  return { ...rival, cls, spell: CLASSES[cls].spells[1] };
}
function raise(run) {
  run.round++;
  run.clock = 0;
  run.freeze = DUEL.freeze;
  run.phase = "fight";
  run.offers = null;
  run.shots.length = 0;
  run.waves.length = 0;
  run.fighters.forEach((me, i) => {
    Object.assign(me, {
      x: i ? DUEL.apart / 2 : -DUEL.apart / 2, z: 0, hp: me.stats.hp, ap: DUEL.apStart, state: "idle", t: 0, since: run.tick, until: 0, mask: 0, want: null,
      dodgeAt: 0, spellAt: 0, ultUsed: false, blockEnd: -99, sharp: false, bleedUntil: 0, bleedNext: 0, slowUntil: 0, weakUntil: 0,
    });
    Object.assign(me.mind, { plan: "bide", until: 0, nextHit: 0, heat: 0, heatAt: 0, seen: 0 });
  });
}

/**
 * A duel about to begin. `setup` names the player's class, one of its two spells and the rank of the rival.
 * Null when the setup names something that does not exist.
 */
export function createRun(seed, setup) {
  const cls = setup && CLASSES[setup.cls], rival = setup && rivalOf(seed, setup.rival);
  if (!cls || !rival || !cls.spells.includes(setup.spell)) return null;
  const run = {
    seed: seed >>> 0, rival: rival.rank, tick: 0, clock: 0, round: 0, freeze: 0, phase: "fight", wins: [0, 0], rounds: [],
    fighters: [fighter(setup.cls, setup.spell, null), fighter(rival.cls, rival.spell, rival.skill)],
    shots: [], waves: [], offers: null, serial: 0, acts: 0, over: null,
  };
  raise(run);
  return run;
}

function to(run, me, state) { me.state = state; me.t = 0; me.since = run.tick; }
function begin(run, me, state) {
  if (me.state === "block") me.blockEnd = run.tick;
  to(run, me, state);
  me.act = ++run.acts;
}
function walk(run, i, dir, pace) {
  if (!dir) return;
  const me = run.fighters[i], [fx, fz] = facing(me, run.fighters[1 - i]), [f, s] = DIRS[dir];
  // Backing away is slower than closing in, and smoke slows every step.
  const v = me.stats.speed * pace * (run.tick < me.slowUntil ? 0.6 : 1), fwd = f < 0 ? f * 0.8 : f;
  me.x = Math.round(me.x + (fx * fwd + fz * s) * v);
  me.z = Math.round(me.z + (fz * fwd - fx * s) * v);
}
function dash(run, i, dir, events) {
  const me = run.fighters[i], [fx, fz] = facing(me, run.fighters[1 - i]), [f, s] = DIRS[dir || 5];
  me.ap -= me.stats.dodgeCost;
  me.dodgeAt = run.tick + me.stats.dodgeCool;
  begin(run, me, "dash");
  me.dx = fx * f + fz * s;
  me.dz = fz * f - fx * s;
  events.push({ type: "dash", who: i });
}
const hurtOf = (run, by, harm) => (run.tick < by.weakUntil ? Math.round(harm * 0.7) : harm);

function harm(run, j, amount, how, events) {
  const me = run.fighters[j], by = run.fighters[1 - j];
  me.hp -= amount;
  if (how.by !== "burn") by.dealt += amount;
  events.push({ type: "hit", who: j, by: how.by, harm: amount });
  if (how.push) {
    const [fx, fz] = how.dx !== undefined ? [how.dx, how.dz] : facing(by, me);
    me.x = Math.round(me.x + fx * how.push);
    me.z = Math.round(me.z + fz * how.push);
  }
  // A gotchi weaving its great spell is not shaken: it takes the harm and goes on.
  if (how.stun && me.state !== "ult" && me.state !== "spin") {
    if (me.state === "cast") { me.spellAt = run.tick + MOVE.cutLock; events.push({ type: "cut", who: j }); }
    if (me.state === "block") me.blockEnd = run.tick;
    to(run, me, "stun");
    me.until = run.tick + how.stun;
    me.want = null;
  }
}

/** One gotchi's tick: what its keys ask for, and what its state lets it do. Blows that fall this tick are gathered, not yet landed. */
function act(run, i, mask, blows, events) {
  const me = run.fighters[i], op = run.fighters[1 - i], was = me.mask, dir = mask & 15;
  me.mask = mask;
  const pressed = (bit) => (mask & bit) !== 0 && (was & bit) === 0;
  for (const ask of ASKS) if (pressed(KEY[ask])) me.want = { ask, till: run.tick + MOVE.buffer };
  if (me.want && run.tick > me.want.till) me.want = null;
  if ((me.state === "stun" || me.state === "recover") && run.tick >= me.until) to(run, me, "idle");
  switch (me.state) {
    case "idle":
    case "block": {
      const ask = me.want?.ask;
      if (ask === "ult" && ultReady(run, me)) {
        me.want = null; me.ultUsed = true;
        begin(run, me, "ult");
        events.push({ type: "ult", who: i, ult: CLASSES[me.cls].ult });
      } else if (ask === "spell" && spellReady(run, me)) {
        me.want = null;
        begin(run, me, "cast");
        events.push({ type: "cast", who: i, spell: me.spell });
      } else if (ask === "dodge" && dodgeReady(run, me)) {
        me.want = null;
        dash(run, i, dir, events);
      } else if (ask === "strike") {
        me.want = null;
        begin(run, me, "wind");
        events.push({ type: "wind", who: i });
      } else {
        if (mask & KEY.block) {
          if (me.state !== "block") { me.sharp = run.tick - me.blockEnd >= MOVE.guardRest; to(run, me, "block"); }
        } else if (me.state === "block") { me.blockEnd = run.tick; to(run, me, "idle"); }
        walk(run, i, dir, me.state === "block" ? 0.35 : 1);
      }
      break;
    }
    case "wind":
      me.t++;
      walk(run, i, dir, 0.5);
      if (me.t >= MOVE.strikeWind) {
        // Still held: the blow is kept back and grows into a charge. Let go: it falls now.
        if (mask & KEY.strike) { me.state = "charge"; events.push({ type: "charge", who: i }); }
        else { blows.push({ kind: "strike", who: i }); to(run, me, "recover"); me.until = run.tick + MOVE.strikeRecover; }
      }
      break;
    case "charge":
      me.t++;
      // A charge can be dropped: into a dodge, into a guard, or by letting go before it is ripe.
      if (me.want?.ask === "dodge" && dodgeReady(run, me)) { me.want = null; dash(run, i, dir, events); break; }
      if (pressed(KEY.block)) { me.want = null; me.sharp = false; to(run, me, "block"); events.push({ type: "feint", who: i }); break; }
      if (!(mask & KEY.strike) || me.t >= MOVE.chargeMax) {
        if (me.t >= MOVE.chargeReady) {
          const [fx, fz] = facing(me, op);
          to(run, me, "lunge"); me.dx = fx; me.dz = fz;
          events.push({ type: "lunge", who: i });
        } else { to(run, me, "recover"); me.until = run.tick + MOVE.cancelRecover; events.push({ type: "feint", who: i }); }
        break;
      }
      if (me.t === MOVE.chargeReady) events.push({ type: "ripe", who: i });
      walk(run, i, dir, 0.3);
      break;
    case "lunge":
      me.t++;
      if (me.t > MOVE.lungeLift) blows.push({ kind: "lunge", who: i });
      break;
    case "dash":
      me.t++;
      me.x = Math.round(me.x + me.dx * MOVE.dashStep);
      me.z = Math.round(me.z + me.dz * MOVE.dashStep);
      if (me.t >= MOVE.dashTicks) to(run, me, "idle");
      break;
    case "cast":
      me.t++;
      if (me.t >= spellOf(me).cast) {
        me.ap -= SPELLS[me.spell].cost;
        me.spellAt = run.tick + spellOf(me).cool;
        blows.push({ kind: "loose", who: i });
        to(run, me, "recover"); me.until = run.tick + MOVE.castRecover;
      }
      break;
    case "ult":
      me.t++;
      if (me.t >= ULTS[CLASSES[me.cls].ult].cast) {
        if (CLASSES[me.cls].ult === "nova") {
          run.waves.push({ id: ++run.serial, who: i, x: me.x, z: me.z, r: 0, spent: false });
          events.push({ type: "nova", who: i });
          to(run, me, "recover"); me.until = run.tick + MOVE.novaRecover;
        } else { to(run, me, "spin"); events.push({ type: "spin", who: i }); }
      }
      break;
    case "spin": {
      me.t++;
      const [fx, fz, d] = facing(me, op), stride = Math.min(MOVE.spinStep, Math.max(0, d - DUEL.body));
      me.x = Math.round(me.x + fx * stride);
      me.z = Math.round(me.z + fz * stride);
      if (me.t % MOVE.spinEvery === 0) blows.push({ kind: "spin", who: i });
      if (me.t >= MOVE.spinTicks) { to(run, me, "recover"); me.until = run.tick + MOVE.spinRecover; }
      break;
    }
  }
}

/** A gathered blow meets the rival as it stands after both have moved: guarded, dodging or open. */
function land(run, blow, events) {
  const who = blow.who, j = 1 - who, me = run.fighters[who], op = run.fighters[j];
  if (blow.kind === "strike") {
    if (gapTo(me, op.x, op.z) > MOVE.strikeReach) return void events.push({ type: "miss", who });
    if (op.state === "dash") return void events.push({ type: "dodged", who: j });
    if (op.state === "block") {
      const counter = op.sharp && run.tick - op.since <= op.stats.counter;
      op.ap = Math.min(DUEL.ap, op.ap + op.stats.blockGain * (counter ? 2 : 1));
      to(run, me, counter ? "stun" : "recover");
      me.until = run.tick + (counter ? MOVE.counterStun : MOVE.strikeRecoil);
      return void events.push({ type: counter ? "counter" : "blocked", who: j });
    }
    return void harm(run, j, hurtOf(run, me, me.stats.strike), { by: "strike", stun: MOVE.hitStun, push: MOVE.strikePush }, events);
  }
  if (blow.kind === "lunge") {
    if (me.state !== "lunge") return;
    for (let n = 0; n < 2; n++) {
      me.x = Math.round(me.x + (me.dx * MOVE.lungeStep) / 2);
      me.z = Math.round(me.z + (me.dz * MOVE.lungeStep) / 2);
      if (gapTo(me, op.x, op.z) > MOVE.lungeReach) continue;
      if (op.state === "dash") { events.push({ type: "dodged", who: j }); break; }
      const broke = op.state === "block";
      to(run, me, "recover"); me.until = run.tick + MOVE.lungeRecover;
      if (broke) events.push({ type: "broken", who: j });
      return void harm(run, j, hurtOf(run, me, me.stats.lunge), { by: "lunge", stun: broke ? MOVE.breakStun : MOVE.lungeStun, push: MOVE.lungePush, dx: me.dx, dz: me.dz }, events);
    }
    if (me.state === "lunge" && me.t >= MOVE.lungeLift + MOVE.lungeTicks) { to(run, me, "recover"); me.until = run.tick + MOVE.lungeMiss; events.push({ type: "miss", who }); }
    return;
  }
  if (blow.kind === "loose") {
    // A spell is aimed where the rival stands once both have moved, whoever's turn came first.
    const spell = SPELLS[me.spell], [fx, fz] = facing(me, op);
    const shot = { id: ++run.serial, kind: me.spell, who, x: Math.round(me.x + fx * 600), z: Math.round(me.z + fz * 600), dx: fx, dz: fz, left: spell.lob ?? spell.life, harm: hurtOf(run, me, spellOf(me).harm) };
    if (spell.lob) Object.assign(shot, { fromX: shot.x, fromZ: shot.z, toX: op.x, toZ: op.z });
    run.shots.push(shot);
    return void events.push({ type: "loose", who, spell: me.spell, id: shot.id });
  }
  if (gapTo(me, op.x, op.z) > MOVE.spinReach) return;
  if (op.state === "dash") return void events.push({ type: "dodged", who: j });
  harm(run, j, hurtOf(run, me, MOVE.spinHarm), { by: "ult", push: 150 }, events);
}

function spellHit(run, shot, events) {
  const j = 1 - shot.who, op = run.fighters[j], spell = SPELLS[shot.kind];
  if (op.state === "dash") return void events.push({ type: "dodged", who: j });
  harm(run, j, shot.harm, { by: "spell", stun: MOVE.spellStun, push: 350, dx: spell.lob ? undefined : shot.dx, dz: spell.lob ? undefined : shot.dz }, events);
  if (spell.bleed) { op.bleedUntil = run.tick + MOVE.bleedTicks; op.bleedNext = run.tick + MOVE.bleedEvery; events.push({ type: "mark", who: j, mark: "bleed" }); }
  if (spell.slow) { op.slowUntil = run.tick + spell.slow; events.push({ type: "mark", who: j, mark: "slow" }); }
  if (spell.weak) { op.weakUntil = run.tick + spell.weak; events.push({ type: "mark", who: j, mark: "weak" }); }
}
/** Spells in the air and waves on the floor move on and meet whoever stands in their way. */
function fly(run, events) {
  for (const shot of run.shots) {
    const spell = SPELLS[shot.kind], op = run.fighters[1 - shot.who];
    if (spell.lob) {
      if (--shot.left > 0) continue;
      shot.gone = true;
      events.push({ type: "burst", spell: shot.kind, at: [shot.toX, shot.toZ] });
      if (gapTo(op, shot.toX, shot.toZ) <= spell.radius) spellHit(run, shot, events);
      continue;
    }
    if (spell.turn) {
      const [tx, tz] = facing(shot, op), nx = shot.dx * (1 - spell.turn) + tx * spell.turn, nz = shot.dz * (1 - spell.turn) + tz * spell.turn, n = Math.sqrt(nx * nx + nz * nz) || 1;
      shot.dx = nx / n;
      shot.dz = nz / n;
    }
    const parts = Math.ceil(spell.speed / 350);
    for (let n = 0; n < parts && !shot.gone; n++) {
      shot.x += (shot.dx * spell.speed) / parts;
      shot.z += (shot.dz * spell.speed) / parts;
      if (gapTo(op, shot.x, shot.z) <= spell.radius) { shot.gone = true; spellHit(run, shot, events); }
    }
    shot.x = Math.round(shot.x);
    shot.z = Math.round(shot.z);
    if (--shot.left <= 0 || shot.x * shot.x + shot.z * shot.z > (DUEL.floor + 1500) * (DUEL.floor + 1500)) shot.gone = true;
  }
  if (run.shots.some((shot) => shot.gone)) run.shots = run.shots.filter((shot) => !shot.gone);
  for (const wave of run.waves) {
    wave.r += MOVE.novaStep;
    const j = 1 - wave.who, op = run.fighters[j], d = gapTo(op, wave.x, wave.z);
    if (!wave.spent && Math.abs(d - wave.r) <= MOVE.novaBand && op.state !== "dash") {
      wave.spent = true;
      const away = d > 0 ? [(op.x - wave.x) / d, (op.z - wave.z) / d] : facing(run.fighters[wave.who], op);
      harm(run, j, hurtOf(run, run.fighters[wave.who], MOVE.novaHarm), { by: "ult", stun: MOVE.novaStun, push: MOVE.novaPush, dx: away[0], dz: away[1] }, events);
    } else if (!wave.spent && wave.r - d > MOVE.novaBand) { wave.spent = true; events.push({ type: "dodged", who: j }); }
  }
  if (run.waves.some((wave) => wave.r > DUEL.floor * 2 + 1000)) run.waves = run.waves.filter((wave) => wave.r <= DUEL.floor * 2 + 1000);
}
/** What time does to a gotchi: spirit returns, a cut bleeds, a second wind mends, the rift burns. */
function wear(run, i, ring, events) {
  const me = run.fighters[i];
  me.ap = Math.min(DUEL.ap, me.ap + me.stats.apTick);
  if (run.tick < me.bleedUntil && run.tick >= me.bleedNext) { me.bleedNext += MOVE.bleedEvery; harm(run, i, 1, { by: "bleed" }, events); }
  if (me.stats.mend && run.clock % me.stats.mend === me.stats.mend - 1 && me.hp > 0 && me.hp < me.stats.hp) me.hp++;
  if (run.clock % DUEL.burnEvery === 0 && me.x * me.x + me.z * me.z > ring * ring) harm(run, i, 1, { by: "burn" }, events);
}
function settle(run) {
  const [a, b] = run.fighters;
  let dx = b.x - a.x, dz = b.z - a.z, d = Math.sqrt(dx * dx + dz * dz);
  if (d < DUEL.body) {
    if (d === 0) { dx = 1; dz = 0; d = 1; }
    const half = (DUEL.body - d) / 2;
    a.x = Math.round(a.x - (dx / d) * half); a.z = Math.round(a.z - (dz / d) * half);
    b.x = Math.round(b.x + (dx / d) * half); b.z = Math.round(b.z + (dz / d) * half);
  }
  for (const me of run.fighters) {
    const r = Math.sqrt(me.x * me.x + me.z * me.z);
    if (r > DUEL.floor) { me.x = Math.round((me.x * DUEL.floor) / r); me.z = Math.round((me.z * DUEL.floor) / r); }
  }
}
/** The three boons offered to a gotchi after a round: ones it does not have yet, drawn from the seed. */
function offersFor(run, i) {
  const me = run.fighters[i];
  return BOON_IDS.filter((id) => !me.boons.includes(id))
    .map((id, n) => [hash(run.seed ^ 0x51ed, run.round * 2 + i, n), id])
    .sort((p, q) => p[0] - q[0] || (p[1] < q[1] ? -1 : 1))
    .slice(0, 3).map((p) => p[1]);
}
function take(run, i, id) {
  const me = run.fighters[i];
  me.boons.push(id);
  me.stats = statsOf(me.cls, me.boons);
}
function judge(run, events) {
  const [a, b] = run.fighters, down = a.hp <= 0 || b.hp <= 0;
  if (!down && run.clock < DUEL.roundTicks) return;
  // By time, the larger share of health left wins. A dead heat goes to whoever dealt more, then to the challenger.
  const mine = down ? a.hp : a.hp * b.stats.hp, theirs = down ? b.hp : b.hp * a.stats.hp;
  const winner = mine !== theirs ? (mine > theirs ? 0 : 1) : b.dealt > a.dealt ? 1 : 0;
  run.wins[winner]++;
  run.rounds.push({ winner, by: down ? "fall" : "time", hp: [Math.max(0, a.hp), Math.max(0, b.hp)], ticks: run.clock });
  events.push({ type: "round", round: run.round, winner, by: down ? "fall" : "time" });
  if (run.wins[winner] >= DUEL.toWin) {
    run.over = winner === 0 ? "won" : "lost";
    run.phase = "over";
    events.push({ type: "over", cause: run.over });
    return;
  }
  run.phase = "break";
  run.offers = [offersFor(run, 0), offersFor(run, 1)];
  // The rival chooses its boon at once; the player's choice opens the next round.
  if (run.fighters[1].skill) take(run, 1, run.offers[1][hash(run.seed ^ 0x77, run.round, 3) % run.offers[1].length]);
}

/** The player takes one of the three boons offered between rounds, and the next round is raised. Null when there is nothing to take. */
export function pick(run, n) {
  const id = run.phase === "break" ? run.offers?.[0]?.[n] : undefined;
  if (!id) return null;
  take(run, 0, id);
  raise(run);
  return [{ type: "boon", who: 0, boon: id }, { type: "start", round: run.round }];
}

/**
 * One tick of the duel with the player's keys. The rival's keys come from its own mind
 * unless they are given (a second player, or a test).
 */
export function step(run, mine = 0, theirs) {
  const events = [];
  if (run.over || run.phase !== "fight") return events;
  const masks = [mine, theirs === undefined ? botKeys(run, 1) : theirs];
  if (run.freeze > 0) {
    // Keys held through the count are not fresh presses when the round opens.
    run.fighters[0].mask = masks[0];
    run.fighters[1].mask = masks[1];
    if (--run.freeze === 0) events.push({ type: "fight", round: run.round });
    run.tick++;
    return events;
  }
  const blows = [], ring = ringAt(run.clock);
  for (let i = 0; i < 2; i++) act(run, i, masks[i], blows, events);
  for (const blow of blows) land(run, blow, events);
  fly(run, events);
  for (let i = 0; i < 2; i++) wear(run, i, ring, events);
  settle(run);
  run.tick++;
  run.clock++;
  judge(run, events);
  return events;
}

/** Where a rival wants to stand: the step, of the nine, that best keeps its distance and stays inside the ring. */
function steer(run, i, want, circle) {
  const me = run.fighters[i], op = run.fighters[1 - i], [fx, fz] = facing(me, op), ring = ringAt(run.clock) - 600, reach = me.stats.speed * 6;
  let best = 0, least = Infinity;
  for (let dir = 0; dir < 9; dir++) {
    const [f, s] = DIRS[dir], x = me.x + (fx * f + fz * s) * reach, z = me.z + (fz * f - fx * s) * reach;
    const d = Math.sqrt((op.x - x) * (op.x - x) + (op.z - z) * (op.z - z)), rim = Math.sqrt(x * x + z * z) - ring;
    const cost = Math.abs(d - want) + (rim > 0 ? rim * 4 : 0) - (dir === circle ? 120 : 0) + (dir === 0 ? 60 : 0);
    if (cost < least) { least = cost; best = dir; }
  }
  return best;
}
function think(run, i, k, d) {
  const me = run.fighters[i], op = run.fighters[1 - i], mind = me.mind, now = run.tick, mage = me.cls === "mage";
  const roll = (salt) => chance(run.seed ^ 0x3c6e, now * 2 + i, salt);
  mind.until = now + k.think + Math.floor(roll(1) * k.think);
  if (roll(2) < 0.3) mind.side = mind.side === 3 ? 7 : 3;
  if (k.ult && ultReady(run, me) && roll(3) < 0.35 && d <= (mage ? 3600 : 2400)) return void (mind.plan = "ult");
  if (spellReady(run, me) && me.ap >= SPELLS[me.spell].cost + (mage ? 0 : 150) && d >= 2300 && roll(4) < k.cast * (mage ? 1 : 0.55)) return void (mind.plan = "cast");
  if (d >= 1800 && d <= 4800 && roll(5) < k.lunge * (op.state === "block" ? 3 : 1)) {
    mind.plan = "lunge";
    mind.release = roll(6) < k.feint ? MOVE.chargeReady - 4 : MOVE.chargeReady + 1 + Math.floor(roll(7) * k.vary);
    mind.until = now + 70;
    return;
  }
  mind.plan = roll(8) < (mage ? k.bold * 0.45 : k.bold) ? "press" : roll(9) < k.guard ? "guard" : "bide";
}
/**
 * The keys a rival presses this tick. It sees what the other gotchi is doing, answers it
 * rightly only as often as its skill allows, and otherwise follows a plan it rethinks every moment.
 * Every roll comes from the seed, so a replay meets the same rival.
 */
export function botKeys(run, i, skill) {
  const me = run.fighters[i], op = run.fighters[1 - i], k = skill ?? me.skill, mind = me.mind, now = run.tick;
  if (run.freeze > 0 || !k || run.phase !== "fight") return 0;
  const d = facing(me, op)[2], age = now - op.since, mage = me.cls === "mage";
  const luck = (salt) => chance(run.seed ^ 0x2f6b, op.act * 2 + i, salt), whim = (salt) => chance(run.seed ^ 0x7c15, now * 2 + i, salt);
  const tap = (bit) => (me.mask & bit ? 0 : bit);

  // A blow under way is carried through: a plain strike needs no key, a charge is held until it is ripe (or dropped as a feint).
  if (me.state === "wind" || me.state === "charge") {
    if (mind.plan !== "lunge") return d > MOVE.strikeReach - 300 ? 1 : 0;
    if (me.t >= mind.release) { mind.plan = me.t >= MOVE.chargeReady ? "bide" : "guard"; mind.until = now + 8; return 0; }
    return KEY.strike | (d > 3000 ? 1 : 0);
  }
  if (me.state !== "idle" && me.state !== "block") return 0;

  // Strikes seen one after another make the next one easier to read; the memory fades in two seconds.
  if (op.state === "wind" && mind.seen !== op.act) { mind.seen = op.act; mind.heat = Math.min(4, mind.heat + 1); mind.heatAt = now; }
  else if (mind.heat && now - mind.heatAt >= 40) { mind.heat--; mind.heatAt = now; }

  // What the rival is seen doing comes first.
  if (op.state === "wind" && d <= MOVE.strikeReach + 500 && luck(1) < k.block + (mind.heat - 1) * k.learn) {
    // A sharp eye waits for the last moment and turns the blow.
    if (age >= (luck(2) < k.counter ? MOVE.strikeWind - 2 : 2)) return KEY.block;
    if (luck(2) < k.counter) return 0;
  }
  if (op.state === "charge") {
    if (d <= MOVE.strikeReach - 150 && luck(3) < k.cut && op.t <= MOVE.chargeReady - 2) return tap(KEY.strike);
    return d < 3600 ? 5 : mind.side;
  }
  if (op.state === "lunge" && luck(4) < k.dodge && dodgeReady(run, me)) return tap(KEY.dodge) | mind.side;
  if (op.state === "cast") {
    if (d <= MOVE.strikeReach - 100 && luck(5) < k.cut && spellOf(op).cast - op.t > MOVE.strikeWind) return tap(KEY.strike);
    if (d > MOVE.strikeReach) return mind.side;
  }
  for (const shot of run.shots) {
    if (shot.who === i) continue;
    const spell = SPELLS[shot.kind], sure = chance(run.seed ^ 0x19a3, shot.id, i) < k.dodge && dodgeReady(run, me);
    if (spell.lob) { if (gapTo(me, shot.toX, shot.toZ) <= spell.radius + 150) return shot.left <= 4 && sure ? tap(KEY.dodge) | 5 : 5; }
    else if (gapTo(me, shot.x, shot.z) <= spell.speed * 3 + spell.radius) return sure ? tap(KEY.dodge) | mind.side : mind.side;
  }
  if (op.state === "ult") return CLASSES[op.cls].ult === "dance" ? 5 : d > 2600 ? 0 : 5;
  if (op.state === "spin") return (d <= MOVE.spinReach + 700 && luck(6) < k.dodge && dodgeReady(run, me) ? tap(KEY.dodge) : 0) | 5;
  for (const wave of run.waves) {
    if (wave.who === i || wave.spent) continue;
    const ahead = gapTo(me, wave.x, wave.z) - wave.r;
    if (ahead >= 0 && ahead <= MOVE.novaStep + MOVE.novaBand && chance(run.seed ^ 0x19a3, wave.id, i) < k.dodge && dodgeReady(run, me)) return tap(KEY.dodge) | 1;
  }
  // An opening is punished.
  const open = op.state === "recover" || op.state === "stun" ? op.until - now : 0;
  if (open > MOVE.strikeWind && d <= MOVE.strikeReach - 100 && luck(7) < k.punish) return tap(KEY.strike) | 1;

  if (now >= mind.until) think(run, i, k, d);
  switch (mind.plan) {
    case "ult": mind.plan = "bide"; return tap(KEY.ult);
    case "cast": mind.plan = mage ? "bide" : "press"; return tap(KEY.spell);
    case "lunge": return KEY.strike | 1;
    case "guard": return KEY.block | steer(run, i, 2000, 0);
    case "press": {
      if (d <= MOVE.strikeReach - 150 && now >= mind.nextHit) {
        mind.nextHit = now + MOVE.strikeWind + MOVE.strikeRecover + Math.floor(whim(1) * k.rest * 2);
        return tap(KEY.strike) | 1;
      }
      // A long way to go is crossed with a dash, if there is spirit to spare.
      if (d > 2800 && me.ap >= 500 && dodgeReady(run, me) && whim(4) < 0.15) return tap(KEY.dodge) | 1;
      return steer(run, i, MOVE.strikeReach - 400, mind.side);
    }
    default: {
      // A Mage keeps its distance, slips away when crowded and strikes only to free itself.
      if (mage && d < 1900) {
        if (dodgeReady(run, me) && me.ap >= 450 && whim(2) < 0.12) return tap(KEY.dodge) | 5;
        if (d <= MOVE.strikeReach - 150 && now >= mind.nextHit && whim(3) < 0.2) { mind.nextHit = now + MOVE.strikeWind + MOVE.strikeRecover + k.rest; return tap(KEY.strike); }
      }
      return steer(run, i, mage ? 4600 : 3200, mind.side);
    }
  }
}

/**
 * What a finished duel is worth: the Guild's shards for a win by the rival's rank, a few for a round
 * taken in a lost duel. `rank` is the rank beaten (0 when the duel was lost).
 */
export function resultOf(run) {
  const won = run.over === "won", kept = { fud: 0, fomo: 0, alpha: 0, kek: 0 }, [a] = run.fighters;
  for (const kind of DUEL_KINDS) kept[kind] = won ? DUEL_PAY[run.rival - 1][kind] : ROUND_PAY[kind] * run.wins[0];
  const last = run.rounds[run.rounds.length - 1];
  return {
    cause: run.over, rival: run.rival, rank: won ? run.rival : 0, wins: run.wins[0], losses: run.wins[1], ticks: run.tick,
    score: a.dealt + run.wins[0] * 150 + (won ? run.rival * 250 + last.hp[0] * 2 : 0), kept,
  };
}

/**
 * A duel as text: "h" with the class, the spell and the rival, then for every change of the keys the ticks since
 * the entry before, "i" and the keys; for a boon taken between rounds "u" and its place ("h012.31i1.4i17.2i1.900u2").
 */
export function encodeDuel(setup, entries) {
  let last = 0;
  const head = "h" + CLASS_IDS.indexOf(setup.cls) + CLASSES[setup.cls].spells.indexOf(setup.spell) + setup.rival;
  return [head, ...entries.map(([tick, verb, n]) => { const text = tick - last + verb + n; last = tick; return text; })].join(".");
}
/** The setup and the entries a text names, or null when it is not such a text. */
export function parseDuel(text) {
  if (typeof text !== "string" || text.length > 60_000) return null;
  const [head, ...parts] = text.split("."), h = /^h([01])([01])([1-3])$/.exec(head);
  if (!h) return null;
  const cls = CLASS_IDS[Number(h[1])], entries = [];
  let tick = 0;
  for (const part of parts) {
    const m = /^(\d{1,5})(?:i(\d{1,3})|u([0-2]))$/.exec(part);
    if (!m) return null;
    tick += Number(m[1]);
    if (m[2] === undefined) entries.push([tick, "u", Number(m[3])]);
    else if (Number(m[2]) > 511 || (Number(m[2]) & 15) > 8) return null;
    else entries.push([tick, "i", Number(m[2])]);
  }
  return { setup: { cls, spell: CLASSES[cls].spells[Number(h[2])], rival: Number(h[3]) }, entries };
}
/**
 * Fights a whole duel from its seed and record. Null when the record cannot be a duel:
 * entries out of order, a boon that was not offered, keys pressed after the end, or a duel left unfinished.
 */
export function replay(seed, record) {
  const run = createRun(seed, record.setup), entries = record.entries;
  if (!run) return null;
  let i = 0, keys = 0;
  while (!run.over) {
    if (i < entries.length && entries[i][0] < run.tick) return null;
    if (run.phase === "break") {
      const entry = entries[i++];
      if (!entry || entry[0] !== run.tick || entry[1] !== "u" || !pick(run, entry[2])) return null;
      continue;
    }
    while (i < entries.length && entries[i][0] === run.tick) {
      if (entries[i][1] !== "i") return null;
      keys = entries[i++][2];
    }
    step(run, keys);
  }
  return i < entries.length ? null : resultOf(run);
}
