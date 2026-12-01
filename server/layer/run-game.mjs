// Portal Run: a seeded side-on run of the Gotchiverse layer (pure and
// deterministic, shared by browser and server). A gotchi runs through three
// stretches of the rift road with a wave of Lickquidators at its heels: it jumps
// thorns and pits, slides under hanging tongues, dashes through Lickquidators and
// gathers shards. Behind the last portal gate the Lickquidator Warden guards a
// cage with a gotchi in it; beat the Warden and the gotchi goes free.
// The browser plays a run from a seed and records every press; the server replays
// the same seed with the same presses and books what the replay yields. Nothing
// here reads a clock or a random source, and every number is whole: distances are
// thousandths of a pace (one tile of the road).

export const RUN = Object.freeze({
  /** One step of the simulation (40 a second). */
  tickMs: 25,
  stretches: 3,
  /** Paces in one stretch of the road; a portal gate stands at the end of each. */
  stretchPaces: 110,
  /** Thousandths of a pace a tick, by stretch: 6, 6.6 and 7.2 paces a second. */
  pace: Object.freeze([150, 165, 180]),
  /** A jump: speed upward and the pull back down (about 1.6 paces high, 0.55 s in the air). */
  jump: 290,
  gravity: 26,
  /** A jump that lands on a Lickquidator bounces up again this much of a jump. */
  bounce: 65,
  /** The gotchi's height standing and sliding, and half its width. */
  stand: 1400,
  crouch: 600,
  half: 300,
  slideTicks: 18,
  /** A dash: twice the pace, no harm from Lickquidators or spit, then a rest before the next. */
  dashTicks: 10,
  dashRest: 44,
  /** A stumble slows the gotchi to this share (in hundredths) of the pace for a while; then a moment without harm. */
  stumbleTicks: 20,
  stumblePace: 40,
  graceTicks: 32,
  /** The wave behind: its lead at the start, the most it can be, what it gives back a tick, what a fall into a pit costs and what a gate gives. */
  leadStart: 6000,
  leadMax: 8000,
  leadRegen: 4,
  pitFall: 3500,
  gatePush: 2000,
  /** Lickquidators walk toward the gotchi once it comes this near. */
  walk: 45,
  wakeReach: 14000,
  /** The Warden: hearts of the gotchi in that fight, strikes to beat it, attacks between two dazes and how long the fight may last. */
  hearts: 3,
  strikes: 3,
  volley: 3,
  dazeTicks: 56,
  wardenTicks: 1800,
  maxTicks: 6000,
});
export const RUN_KINDS = Object.freeze(["fud", "fomo", "alpha", "kek"]);
/** Points of a run: a pace is one, each shard by kind, a banished Lickquidator, a strike on the Warden and the cage opened (with each heart left). */
export const RUN_POINTS = Object.freeze({ fud: 5, fomo: 8, alpha: 15, kek: 30, lick: 10, strike: 50, freed: 300, heart: 40 });
/** What the Warden's defeat adds to the shards gathered on the road. Tuning proposal, see docs/GOTCHIVERSE-GAMES.md. */
export const WARDEN_PAY = Object.freeze({ fud: 0, fomo: 0, alpha: 2, kek: 1 });
/** The Warden's four attacks and what escapes them: in the air, sliding, or sliding or dashing. */
export const ATTACKS = Object.freeze(["sweep", "swing", "stomp", "spit"]);
/** Gotchis a Warden may keep caged. A freed one walks into the world. */
export const CAGED = Object.freeze([
  "Bramblewisp", "Moth Marrow", "Little Ozzle", "Tansy Driftlight", "Old Quill", "Fennel Hush", "Juniper Glim", "Wren of the Rift",
  "Sorrel Gleam", "Pocket Nimbus", "Thistledown", "Ember Mote",
]);

function hash(seed, a, b) {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const purse = () => ({ fud: 0, fomo: 0, alpha: 0, kek: 0 });
/** Obstacles by stretch: [thorn, bar, pit, lick] weights, the room between two of them, and a pit's width. */
const STRETCH = [
  { weights: [40, 30, 15, 15], room: [9000, 12000], pit: 1800 },
  { weights: [30, 25, 20, 25], room: [7600, 10400], pit: 2100 },
  { weights: [25, 25, 20, 30], room: [6800, 9200], pit: 2400 },
];
const KINDS = ["thorn", "bar", "pit", "lick"];
const WIDTH = { thorn: 800, bar: 1200, lick: 700 };
/** Where shards may lie: on the road (low) or high above a thorn or a pit, where only a good jump reaches. */
const LOW = 500, HIGH = 2500;

/**
 * The road of one seed: obstacles and shards in order, the three gates, the
 * Warden's place and the gotchi in its cage. Every stretch starts with a breather.
 */
export function createTrack(seed) {
  const items = [], gates = [];
  let id = 0;
  for (let s = 0; s < RUN.stretches; s++) {
    const plan = STRETCH[s], start = s * RUN.stretchPaces * 1000, end = start + RUN.stretchPaces * 1000, slots = [];
    let at = start + 12000, n = 0;
    while (at < end - 9000) {
      const roll = hash(seed, s * 101 + 7, n) % 100;
      let kind = 0, acc = plan.weights[0];
      while (roll >= acc) acc += plan.weights[++kind];
      const type = KINDS[kind], width = type === "pit" ? plan.pit : WIDTH[type];
      items.push({ id: id++, type, x0: at, x1: at + width });
      slots.push({ type, x0: at, x1: at + width });
      const room = plan.room[0] + (hash(seed, s * 101 + 9, n) % (plan.room[1] - plan.room[0]));
      at += width + room;
      n++;
    }
    // A pair of shards on the road, in the room after one obstacle, and one ALPHA high over a thorn or a pit.
    const kind = ["fud", "fud", "fomo"][s], x = slots[hash(seed, s * 101 + 13, 0) % slots.length].x1 + 3000;
    items.push({ id: id++, type: "shard", kind, x0: x, x1: x, y: LOW });
    items.push({ id: id++, type: "shard", kind, x0: x + 1100, x1: x + 1100, y: LOW });
    const over = slots.filter((slot) => slot.type === "thorn" || slot.type === "pit");
    if (over.length) {
      const slot = over[hash(seed, s * 101 + 19, 0) % over.length], x = Math.floor((slot.x0 + slot.x1) / 2);
      items.push({ id: id++, type: "shard", kind: "alpha", x0: x, x1: x, y: HIGH });
    }
    gates.push(end);
  }
  items.sort((a, b) => a.x0 - b.x0 || a.id - b.id);
  return { seed, items, gates, end: gates[gates.length - 1], caged: CAGED[hash(seed, 0xca9e, 1) % CAGED.length] };
}
/** Where a Lickquidator of the road stands at a tick, once it has woken. */
export const lickAt = (lick, tick) => lick.x0 - RUN.walk * Math.max(0, tick - (lick.wake ?? tick));
/** The Warden's attack after a number of attacks: which one and how long it is announced before it lands. */
export function attackOf(seed, n, strikes) {
  return { type: ATTACKS[hash(seed, 0x5a7d, n) % ATTACKS.length], tell: Math.max(14, 30 - strikes * 5) };
}
/** Ticks an attack stays dangerous once it lands. */
export const ACTIVE = Object.freeze({ sweep: 6, swing: 6, stomp: 5, spit: 3 });

export function createRun(seed) {
  const track = createTrack(seed);
  return {
    track, tick: 0, x: 0, y: 0, vy: 0, slide: 0, dash: 0, rest: 0, stumble: 0, grace: 0, lead: RUN.leadStart, stretch: 0, gates: 0,
    carried: purse(), points: 0, banished: 0, taken: new Set(), gone: new Set(), licks: track.items.filter((item) => item.type === "lick").map((item) => ({ ...item, wake: null })),
    next: 0, phase: "road", hearts: RUN.hearts, warden: null, strikes: 0, over: null,
  };
}
/** Whether a press can be taken now: "j" jumps from the ground, "s" slides on the ground, "d" dashes once rested. */
export function canAct(run, act) {
  if (run.over) return false;
  if (act === "j") return run.y === 0 && run.vy === 0;
  if (act === "s") return run.y === 0 && run.vy === 0 && run.slide === 0;
  if (act === "d") return run.rest === 0 && run.dash === 0;
  return false;
}
const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;
function hurt(run, events, what) {
  run.stumble = RUN.stumbleTicks;
  run.grace = RUN.graceTicks;
  run.slide = 0;
  events.push({ type: "hit", what, x: run.x });
}
/** A banished Lickquidator drops a shard two times in five. */
function banish(run, lick, events) {
  run.gone.add(lick.id);
  run.banished++;
  run.points += RUN_POINTS.lick;
  const roll = hash(run.track.seed ^ 0x11c, lick.id, 3) % 100, kind = roll < 24 ? "fud" : roll < 40 ? "fomo" : null;
  if (kind) { run.carried[kind]++; run.points += RUN_POINTS[kind]; }
  events.push({ type: "banish", x: lickAt(lick, run.tick), kind });
}

/** One step of the run. `act` is the press of this tick, if any. */
export function step(run, act = null) {
  const events = [];
  if (run.over) return events;
  if (act && canAct(run, act)) {
    if (act === "j") { run.vy = RUN.jump; run.slide = 0; events.push({ type: "jump" }); }
    else if (act === "s") { run.slide = RUN.slideTicks; events.push({ type: "slide" }); }
    else { run.dash = RUN.dashTicks; run.rest = RUN.dashRest; events.push({ type: "dash" }); }
    if (run.phase === "warden" && act === "d" && run.warden.state === "daze") {
      run.warden.state = "reel"; run.warden.timer = 24; run.strikes++;
      run.points += RUN_POINTS.strike;
      events.push({ type: "strike", strikes: run.strikes });
      if (run.strikes >= RUN.strikes) { run.over = "freed"; run.points += RUN_POINTS.freed + run.hearts * RUN_POINTS.heart; events.push({ type: "freed", name: run.track.caged }); }
    }
  }
  // Up and down.
  if (run.y > 0 || run.vy > 0) {
    run.y += run.vy;
    run.vy -= RUN.gravity;
    if (run.y <= 0) { run.y = 0; run.vy = 0; events.push({ type: "land" }); }
  }
  const sliding = run.slide > 0 && run.y === 0, top = run.y + (sliding ? RUN.crouch : RUN.stand);
  if (run.phase === "road") {
    const pace = RUN.pace[run.stretch];
    let speed = run.stumble > 0 ? Math.floor((pace * RUN.stumblePace) / 100) : pace;
    if (run.dash > 0) speed *= 2;
    run.x += speed;
    run.lead = Math.min(RUN.leadMax, run.lead + speed - pace + RUN.leadRegen);
    // Lickquidators wake when the gotchi comes near and walk toward it.
    for (const lick of run.licks) if (lick.wake === null && lick.x0 - run.x <= RUN.wakeReach) lick.wake = run.tick;
    const items = run.track.items, left = run.x - RUN.half, right = run.x + RUN.half;
    while (run.next < items.length && items[run.next].x1 < left - 3000) run.next++;
    for (let i = run.next; i < items.length && items[i].x0 <= right + 3000; i++) {
      const item = items[i];
      if (item.type === "shard") {
        if (!run.taken.has(item.id) && Math.abs(item.x0 - run.x) <= 600 && item.y >= run.y - 200 && item.y <= top + 300) {
          run.taken.add(item.id);
          run.carried[item.kind]++;
          run.points += RUN_POINTS[item.kind];
          events.push({ type: "shard", kind: item.kind, id: item.id });
        }
        continue;
      }
      if (item.type === "lick" || run.grace > 0) continue;
      if (item.type === "thorn" && overlaps(left, right, item.x0, item.x1) && run.y < 700) hurt(run, events, "thorn");
      else if (item.type === "bar" && overlaps(left, right, item.x0, item.x1) && top > 900) hurt(run, events, "bar");
      else if (item.type === "pit" && run.x >= item.x0 + 200 && run.x <= item.x1 - 200 && run.y === 0) {
        run.lead -= RUN.pitFall;
        run.x = item.x1 + 600;
        hurt(run, events, "pit");
      }
    }
    for (const lick of run.licks) {
      if (run.gone.has(lick.id) || lick.wake === null) continue;
      const at = lickAt(lick, run.tick);
      if (!overlaps(left, right, at - 350, at + 350)) continue;
      if (run.dash > 0) banish(run, lick, events);
      else if (run.vy < 0 && run.y >= 400) { banish(run, lick, events); run.vy = Math.floor((RUN.jump * RUN.bounce) / 100); }
      else if (run.y < 1000 && run.grace === 0) hurt(run, events, "lick");
    }
    if (run.x >= run.track.gates[run.stretch]) {
      run.gates++;
      run.lead = Math.min(RUN.leadMax, run.lead + RUN.gatePush);
      events.push({ type: "gate", gate: run.gates });
      if (run.gates >= RUN.stretches) {
        // The last gate seals behind the gotchi: the wave stays outside, the Warden waits inside.
        run.phase = "warden";
        run.x = run.track.end;
        run.warden = { n: 0, state: "rest", timer: 40, attack: null, since: run.tick };
        events.push({ type: "warden" });
      } else run.stretch++;
    }
    if (run.lead <= 0) { run.lead = 0; run.over = "caught"; events.push({ type: "caught" }); }
  } else if (run.phase === "warden" && !run.over) {
    const w = run.warden;
    w.timer--;
    if (w.state === "strike" && run.grace === 0) {
      const a = w.attack.type, safe = a === "swing" ? sliding : a === "spit" ? sliding || run.dash > 0 : run.y >= 500;
      if (!safe) {
        run.hearts--;
        run.grace = RUN.graceTicks;
        run.slide = 0;
        events.push({ type: "hit", what: a, x: run.x });
        if (run.hearts <= 0) { run.over = "thrown"; events.push({ type: "thrown" }); }
      }
    }
    if (!run.over && w.timer <= 0) {
      if (w.state === "rest" || w.state === "reel" || (w.state === "strike" && w.n % RUN.volley !== 0) || w.state === "daze") {
        w.attack = attackOf(run.track.seed, w.n, run.strikes);
        w.state = "tell"; w.timer = w.attack.tell;
        events.push({ type: "tell", attack: w.attack.type });
      } else if (w.state === "tell") {
        w.state = "strike"; w.timer = ACTIVE[w.attack.type]; w.n++;
        events.push({ type: "attack", attack: w.attack.type });
      } else {
        w.state = "daze"; w.timer = RUN.dazeTicks;
        events.push({ type: "daze" });
      }
    }
    if (!run.over && run.tick - w.since >= RUN.wardenTicks) { run.over = "thrown"; events.push({ type: "thrown" }); }
  }
  if (run.slide > 0) run.slide--;
  if (run.dash > 0) run.dash--;
  if (run.rest > 0) run.rest--;
  if (run.stumble > 0) run.stumble--;
  if (run.grace > 0) run.grace--;
  run.tick++;
  if (!run.over && run.tick >= RUN.maxTicks) { run.over = "caught"; events.push({ type: "caught" }); }
  if (run.over) events.push({ type: "over", cause: run.over });
  return events;
}

/** Paces run, up to the end of the road. */
export const pacesOf = (run) => Math.floor(Math.min(run.x, run.track.end) / 1000);
/** What a finished run is worth: every shard gathered comes home however it ends, and the Warden's defeat adds its pay. */
export function resultOf(run) {
  const kept = { ...run.carried }, freed = run.over === "freed";
  if (freed) for (const kind of RUN_KINDS) kept[kind] += WARDEN_PAY[kind];
  return {
    cause: run.over, paces: pacesOf(run), gates: run.gates, strikes: run.strikes, banished: run.banished, hearts: run.phase === "warden" ? run.hearts : RUN.hearts,
    freed: freed ? run.track.caged : null, ticks: run.tick, score: pacesOf(run) + run.points, kept,
  };
}

/** Presses as text: for each the ticks since the one before, then its letter ("40j18s7d"). */
export function encodeRun(presses) {
  let out = "", last = 0;
  for (const [tick, act] of presses) { out += tick - last + act; last = tick; }
  return out;
}
/** The presses a text names as [tick, letter], or null when it is not such a text. */
export function parseRun(text) {
  if (typeof text !== "string" || text.length > 20_000 || !/^(\d{1,4}[jsd])*$/.test(text)) return null;
  const presses = [];
  let tick = 0;
  for (const m of text.matchAll(/(\d{1,4})([jsd])/g)) { tick += Number(m[1]); presses.push([tick, m[2]]); }
  for (let i = 1; i < presses.length; i++) if (presses[i][0] === presses[i - 1][0]) return null;
  return presses;
}
/**
 * Plays a whole run from its seed and presses. Null when a press cannot have
 * been made (in the air, still resting, after the end) or the run is not over.
 */
export function replay(seed, presses) {
  const run = createRun(seed);
  let i = 0;
  while (!run.over) {
    let act = null;
    if (i < presses.length && presses[i][0] === run.tick) {
      act = presses[i++][1];
      if (!canAct(run, act)) return null;
    }
    step(run, act);
  }
  return i < presses.length ? null : resultOf(run);
}
