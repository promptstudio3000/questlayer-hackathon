// The pouch, the Portal Bank and the Lickquidators who hunt (docs/GOTCHIVERSE-POUCH.md).
//
// Everything an explorer gains lands in the pouch: shards, spoils, gifts, errands and the
// Guild games. Only what is banked in the hall of the Great Portal is safe, and the Portal
// keeps a tenth of every deposit for its war chest, which pays the towers of the Great
// Battle. Beyond the wards, in Tier 2 and Tier 3 land of the Night half, a Lickquidator
// hunts an explorer strong enough to fight it: three licks and the gotchi falls, and the
// Lickquidator that felled it swallows half the pouch until the tide turns.
//
// State. p.alchemica stays all the Alchemica an explorer owns; p.banked is the part safe
// in the bank, never more than p.alchemica; the pouch is the difference. So every gain the
// rest of the layer books lands in the pouch, and every price is paid from the pouch first
// and from the bank after, without a line changed there. settlePouch() keeps p.banked
// within p.alchemica after anything has been spent.
//
// The hunt is read from the walk the server already checks: huntStep() takes each position
// sample, moves the hunters towards the explorer between the samples and counts the licks
// that land. The browser only draws what it is told and guesses the moments in between.
// Nothing here moves QGOLD or touches the treasury.
import { ALCHEMICA, ALCHEMICA_NAMES, zoneAt } from "./gotchiverse-finds.mjs";
import { EQUATOR_Z } from "./world.mjs";
import { altarLanding, courtLanding } from "./great-altar.mjs";
import { WARDS, lickById, lickSpot, licksNear } from "./gotchiverse-wild.mjs";

/** Percent of each kind the Portal keeps from a deposit, rounded down. */
export const TITHE = 10;
/** The Portal Bank: anywhere in the hall between the Pilgrims’ Gate and the Great Altar. */
export const BANK = Object.freeze({ id: "portal-bank", name: "Portal Bank", x: altarLanding.x, y: altarLanding.y, z: altarLanding.z, reach: 16 });
/** Where a fallen gotchi wakes: the nearest ward. */
export const WAKES = Object.freeze([
  Object.freeze({ name: "Lantern Court", x: courtLanding.x, y: courtLanding.y, z: courtLanding.z }),
  Object.freeze({ name: "the hall of the Great Portal", x: altarLanding.x, y: altarLanding.y, z: altarLanding.z }),
]);
/** The hunt, in blocks, blocks per second and milliseconds. Tuning proposals, measured in tests/gotchiverse-pouch.test.mjs. */
export const HUNT = Object.freeze({
  hearts: 3,
  /** A Lickquidator on its beat notices an explorer this close. */
  notice: 10,
  /** It keeps this far off and lashes its long tongue; stepping in closer is a bonk. */
  keep: 3,
  /** The lick lands on anyone this close when the tell ends. */
  reach: 3.8,
  speed: Object.freeze({ soldier: 5, speedy: 6.5 }),
  /** The glowing tongue before every lick; the hunter keeps closing in meanwhile. */
  tellMs: 1000,
  /** At least this long between two licks of one hunter; the first may come sooner. */
  gapMs: 3000, firstMs: 600,
  /** A hunter gives up after this long and rests on its beat before it notices anyone again. */
  giveUpMs: 12_000, restMs: 6000,
  /** A bonk throws a hunter back to its beat; it may come again after this. */
  bonkRestMs: 2000,
  /** One heart comes back after this long without a lick; all of them at once inside a ward. */
  regenMs: 20_000,
  stepMs: 100,
  /** Samples further apart than this (a portal, the arch, a reconnect) start the hunt afresh. */
  jump: 30, gapLimitMs: 3000,
});

const zero = () => ({ fud: 0, fomo: 0, alpha: 0, kek: 0 });
const assert = (ok, message, status = 400) => { if (!ok) throw Object.assign(new Error(message), { status }); };
const spoken = (amounts) => ALCHEMICA.filter((k) => amounts[k]).map((k) => amounts[k] + " " + ALCHEMICA_NAMES[k]).join(", ");
const sum = (amounts) => ALCHEMICA.reduce((n, k) => n + (amounts[k] ?? 0), 0);

// ---- pouch and bank ------------------------------------------------------------

/**
 * Keeps p.banked within what the explorer owns. On first sight everything already owned counts
 * as banked: Alchemica gathered before the pouch existed is never put at risk.
 */
export function settlePouch(p) {
  p.alchemica ??= zero();
  p.banked ??= { ...p.alchemica };
  for (const k of ALCHEMICA) p.banked[k] = Math.max(0, Math.min(Math.floor(p.banked[k]) || 0, p.alchemica[k] ?? 0));
  return p;
}
/** What the explorer carries: owned minus banked. */
export const carriedOf = (p) => Object.fromEntries(ALCHEMICA.map((k) => [k, Math.max(0, (p.alchemica?.[k] ?? 0) - (p.banked?.[k] ?? 0))]));
/** What is safe in the bank. */
export const bankedOf = (p) => Object.fromEntries(ALCHEMICA.map((k) => [k, Math.min(p.banked?.[k] ?? 0, p.alchemica?.[k] ?? 0)]));
/** The Portal’s tenth of a deposit. */
export const titheOf = (carried) => Object.fromEntries(ALCHEMICA.map((k) => [k, Math.floor(((carried[k] ?? 0) * TITHE) / 100)]));
/** In the hall of the Great Portal, on the Night half. */
export const atBank = (h, r) => !!r && !h.south && r.z < EQUATOR_Z && Math.hypot(r.x - BANK.x, r.z - BANK.z) <= BANK.reach && Math.abs(r.y - BANK.y) <= 4;

export function pouchView(w, p, h, r) {
  const carried = carriedOf(p);
  return {
    carried, banked: bankedOf(p), tithe: TITHE, toll: titheOf(carried), chest: { ...zero(), ...(w.defence ?? {}) },
    bank: { name: BANK.name, x: BANK.x, z: BANK.z, reach: BANK.reach }, atBank: atBank(h, r),
  };
}

/** pouch-bank: the whole pouch into the bank, less the Portal’s tenth for its war chest. */
export function pouchAction(w, p, h, r, cmd) {
  assert(cmd === "pouch-bank", "Unknown pouch action.", 404);
  assert(atBank(h, r), "Carry your pouch to the Portal Bank, in the hall of the Great Portal beyond the Lantern Arch.", 409);
  const carried = carriedOf(p);
  assert(sum(carried) > 0, "Your pouch is empty. There is nothing to bank.", 409);
  const toll = titheOf(carried), chest = (w.defence ??= zero());
  for (const k of ALCHEMICA) { p.alchemica[k] -= toll[k]; chest[k] = (chest[k] ?? 0) + toll[k]; }
  p.banked = { ...p.alchemica };
  return sum(toll)
    ? "The Portal keeps its tenth for the defence of the realm: " + spoken(toll) + ". Everything else rests safe in the Portal Bank."
    : "The Portal waives its tenth on so light a pouch. Everything rests safe in the Portal Bank.";
}

// ---- the hunt ------------------------------------------------------------------

const inWard = (x, z) => WARDS.some(([wx, wz, radius]) => Math.hypot(x - wx, z - wz) < radius);
/** Tier of the hunting ground under a column: 2 or 3 in the wild land of the Night half, 0 anywhere safe. */
export function huntingGround(seed, x, z) {
  if (!(z < EQUATOR_Z) || inWard(x, z)) return 0;
  const tier = zoneAt(seed, x, z, true).tier;
  return tier >= 2 ? tier : 0;
}
/** Whether Lickquidators may hunt this explorer here: hunting ground of a tier the explorer can fight. */
export const atRisk = (seed, x, z, tier) => { const ground = huntingGround(seed, x, z); return ground > 0 && tier >= ground; };

function book(p) {
  const b = (p.hunt ??= {});
  b.hearts ??= HUNT.hearts; b.calm ??= 0; b.last ??= null; b.hunters ??= {}; b.rest ??= {};
  return b;
}
/** Hearts come back one by one while nothing licks the gotchi, also while nobody is watching. */
function mend(b, t) {
  if (b.hearts >= HUNT.hearts) { b.hearts = HUNT.hearts; return; }
  const n = Math.floor((t - b.calm) / HUNT.regenMs);
  if (n <= 0) return;
  b.hearts = Math.min(HUNT.hearts, b.hearts + n);
  b.calm += n * HUNT.regenMs;
}
const wakeFor = (x, z) => WAKES.reduce((best, w) => (Math.hypot(w.x - x, w.z - z) < Math.hypot(best.x - x, best.z - z) ? w : best));
const tideOfLick = (id) => Number(String(id).split(":")[1]);
/** The swallowed half waits only while its Lickquidator prowls: until the tide turns. */
function spillOf(p, tide) {
  if (p.spill && tideOfLick(p.spill.lick) !== tide) p.spill = null;
  return p.spill ?? null;
}

/** The gotchi falls: half of each kind in the pouch goes down the gullet of the Lickquidator that felled it. */
function fall(p, b, id, t, x, z) {
  const carried = carriedOf(p), loot = Object.fromEntries(ALCHEMICA.map((k) => [k, Math.floor(carried[k] / 2)]));
  for (const k of ALCHEMICA) p.alchemica[k] -= loot[k];
  // A second fall in the same tide adds to what is already swallowed, and the newest Lickquidator holds it all.
  const before = p.spill && tideOfLick(p.spill.lick) === tideOfLick(id) ? p.spill.loot : null;
  if (before) for (const k of ALCHEMICA) loot[k] += before[k] ?? 0;
  p.spill = sum(loot) ? { lick: id, loot, at: t } : null;
  b.hunters = {}; b.rest = {}; b.hearts = HUNT.hearts; b.calm = t; b.last = null;
  const wake = wakeFor(x, z);
  return { at: t, lick: id, loot, wake: { x: wake.x, y: wake.y, z: wake.z, name: wake.name } };
}

/**
 * One position sample of the explorer (x, z at a moment `at`). Moves every hunter from the last
 * sample to this one in steps of HUNT.stepMs, along the straight line between the two samples, and
 * counts the licks. ctx: { seed, tide, tier, marks } where marks are the explorer's bonks this tide
 * (p.wild.licks). Returns { licks, fell } and leaves the state in p.hunt.
 */
export function huntStep(p, sample, ctx) {
  const b = book(p), last = b.last, at = sample.at;
  if (last && at > last.at) mend(b, last.at);
  b.last = { x: sample.x, z: sample.z, at };
  for (const [id, until] of Object.entries(b.rest)) if (until <= at) delete b.rest[id];
  const out = { licks: 0, fell: null };
  if (!last || at <= last.at || at - last.at > HUNT.gapLimitMs || Math.hypot(sample.x - last.x, sample.z - last.z) > HUNT.jump) {
    b.hunters = {};
    mend(b, at);
    if (inWard(sample.x, sample.z)) b.hearts = HUNT.hearts;
    return out;
  }
  const marks = ctx.marks ?? {}, open = (lick) => lick && lick.tier >= 2 && ctx.tier >= lick.tier && !marks[lick.id]?.gone && tideOfLick(lick.id) === ctx.tide;
  const ground = huntingGround(ctx.seed, sample.x, sample.z) || huntingGround(ctx.seed, last.x, last.z);
  const licks = new Map();
  if (ground) for (const lick of licksNear(ctx.seed, ctx.tide, sample.x, sample.z, HUNT.notice + 24)) if (open(lick)) licks.set(lick.id, lick);
  for (const id of Object.keys(b.hunters)) { const lick = licks.get(id) ?? lickById(ctx.seed, id); if (open(lick)) licks.set(id, lick); else delete b.hunters[id]; }
  const span = at - last.at;
  for (let t = Math.min(at, last.at + HUNT.stepMs); ; t = Math.min(at, t + HUNT.stepMs)) {
    const f = (t - last.at) / span, x = last.x + (sample.x - last.x) * f, z = last.z + (sample.z - last.z) * f;
    const wild = huntingGround(ctx.seed, x, z) > 0;
    if (inWard(x, z)) b.hearts = HUNT.hearts;
    let felledBy = null;
    for (const [id, lick] of licks) {
      const hunter = b.hunters[id];
      if (hunter) {
        // A lick once told is always struck; otherwise the hunt ends off the hunting ground or after a while.
        if (hunter.tell === null && (!wild || t - hunter.since > HUNT.giveUpMs)) { delete b.hunters[id]; b.rest[id] = t + HUNT.restMs; continue; }
        // It closes in, also while its tongue glows, but never nearer than HUNT.keep: one step more and it is bonked.
        const d = Math.hypot(x - hunter.x, z - hunter.z), stride = (HUNT.speed[lick.kind] ?? HUNT.speed.soldier) * HUNT.stepMs / 1000;
        if (d > HUNT.keep) { const s = Math.min(stride, d - HUNT.keep) / d; hunter.x += (x - hunter.x) * s; hunter.z += (z - hunter.z) * s; }
        const near = Math.hypot(x - hunter.x, z - hunter.z) <= HUNT.reach;
        if (hunter.tell !== null) {
          if (t >= hunter.tell + HUNT.tellMs) {
            hunter.tell = null; hunter.struck = t;
            if (near) { b.hearts--; b.calm = t; out.licks++; felledBy = id; }
          }
        } else if (near && t - hunter.struck >= HUNT.gapMs) hunter.tell = t;
      } else if (wild && !(b.rest[id] > t)) {
        const spot = lickSpot(lick, t / 1000, marks[id]?.hits ?? 0);
        if (Math.hypot(x - spot.x, z - spot.z) <= HUNT.notice) b.hunters[id] = { x: spot.x, z: spot.z, since: t, tell: null, struck: t - HUNT.gapMs + HUNT.firstMs };
      }
    }
    if (b.hearts <= 0) { out.fell = fall(p, b, felledBy, t, x, z); return out; }
    mend(b, t);
    if (t >= at) break;
  }
  return out;
}

/** Where a Lickquidator stands now for this explorer: at the hunt, or on its beat. */
export function huntSpot(p, lick, nowMs, hits = 0) {
  const hunter = p.hunt?.hunters?.[lick.id];
  return hunter ? { x: hunter.x, z: hunter.z, heading: 0 } : lickSpot(lick, nowMs / 1000, hits);
}
/** A bonk throws a hunter back to its beat and cancels a lick it was about to land. */
export function huntBonked(p, id, nowMs) {
  const b = p.hunt;
  if (!b?.hunters?.[id]) return;
  delete b.hunters[id];
  b.rest[id] = nowMs + HUNT.bonkRestMs;
}
/** The Lickquidator holding the swallowed half is banished: the explorer wins it back. Null when it held nothing. */
export function reclaim(p, id, tide) {
  const spill = spillOf(p, tide);
  if (!spill || spill.lick !== id) return null;
  for (const k of ALCHEMICA) p.alchemica[k] += spill.loot[k] ?? 0;
  p.spill = null;
  return "It coughs up all it swallowed: " + spoken(spill.loot) + ".";
}

/** What the world view and the HUD need of the hunt. */
export function huntView(p, ctx, nowMs) {
  const b = book(p), spill = spillOf(p, ctx.tide), here = b.last;
  mend(b, nowMs);
  const holder = spill && lickById(ctx.seed, spill.lick);
  return {
    hearts: b.hearts, max: HUNT.hearts,
    risk: !!here && atRisk(ctx.seed, here.x, here.z, ctx.tier),
    hunters: Object.entries(b.hunters).map(([id, hunter]) => ({ id, x: hunter.x, z: hunter.z, tell: hunter.tell === null ? null : Math.max(0, hunter.tell + HUNT.tellMs - nowMs) })),
    spill: spill && holder ? { lick: spill.lick, loot: spill.loot, x: holder.x, z: holder.z, name: zoneAt(ctx.seed, holder.x, holder.z, true).name } : null,
  };
}
