// The living land of the Gotchiverse (pure and deterministic where the browser
// must agree with the server). Dwellers are gotchis who live out in the regions:
// they greet a traveller, hand over a small gift, ask one errand a day, and the
// cartographers among them sell an epic survey. Lickquidators prowl the richer
// land every tide; an explorer who catches one bonks it out of the realm and
// keeps its spoils. Alchemica is only ever gathered or won here, never charged.
import { hash, column, isSolid, SEA_LEVEL, BLOCK, EQUATOR_Z, nightFrameZ } from "./world.mjs";
import { naturalExpeditionBlock } from "./expedition-world.mjs";
import { ALCHEMICA, ALCHEMICA_WEIGHT, zoneAt } from "./gotchiverse-finds.mjs";
import { estateSurface } from "./realm-estate.mjs";

export const DWELLER_CELL = 72;
export const LICK_CELL = 112;
/** The browser offers a talk this close; the server allows for the dweller's stroll and latency. */
export const TALK_TOUCH = 5.5;
export const TALK_REACH = 11;
export const BONK_TOUCH = 2.2;
export const BONK_REACH = 9;
/** A bonked Lickquidator leaps this far round its beat (radians). */
export const LICK_LEAP = 2.4;
export const DAILY_GIFTS = 6;
export const DAILY_ERRANDS = 3;
/** QGOLD a cartographer asks for an epic survey; it returns to the treasury. */
export const EPIC_FEE = 3;
export const MARK_REACH = 9;

const assert = (ok, message, status = 400) => { if (!ok) throw Object.assign(new Error(message), { status }); };
const mix = (seed, a, b, c) => hash(hash(seed, a, b), c, a ^ b);
const BUILT = new Set([BLOCK.rampart, BLOCK.plank, BLOCK.brick, BLOCK.glass, BLOCK.lantern]);
// Lantern Court and the Great Portal are warded: nothing prowls within sight of them.
export const WARDS = Object.freeze([[12, 1, 150], [0, -700, 130]]);
const sameHalf = (a, b) => (a >= EQUATOR_Z) === (b >= EQUATOR_Z);
/**
 * Dry ground where a creature may stand; null elsewhere. The browser steps a
 * dweller clear of walls. `wild` creatures also keep off the roads and out of the wards.
 */
function footing(seed, x, z, wild = false) {
  const col = column(seed, x, z, true);
  if (col.height < SEA_LEVEL || BUILT.has(col.top)) return null;
  // Not inside a rock face or a mine: there must be air to stand in.
  if (isSolid(naturalExpeditionBlock(seed, x, col.height + 1, z, true)) || isSolid(naturalExpeditionBlock(seed, x, col.height + 2, z, true))) return null;
  // The Day half mirrors the Night half, wards and all.
  if (wild && (col.top === BLOCK.path || WARDS.some(([wx, wz, r]) => Math.hypot(x - wx, nightFrameZ(z) - wz) < r))) return null;
  return col.height + 1;
}

// ---- dwellers ----------------------------------------------------------------

const FIRST = ["Moss", "Quill", "Bramble", "Pip", "Fenn", "Ember", "Tallow", "Wick", "Sorrel", "Juniper", "Nettle", "Cobble", "Marrow", "Thistle", "Ossian", "Lumen",
  "Rook", "Saffron", "Dapple", "Hollis", "Ivo", "Pebble", "Wren", "Zephyr", "Gable", "Finch", "Morrow", "Tansy", "Bodkin", "Clove", "Sedge", "Lark"];
const LAST = ["Glimmerwick", "Underbough", "Softstep", "Brightledger", "Kindlewisp", "Half-Haunt", "Moonpocket", "Tidewatcher", "Shardcomb", "Lanternjaw", "Farwander", "Ninefingers",
  "Coinless", "Dewcollar", "Quietus", "Hearthless"];
const TRADES = {
  forest: "forager", tree: "forager", cave: "forager", glade: "forager",
  dune: "prospector", antenna: "prospector", pyramid: "prospector", springs: "prospector", volcano: "prospector", ruins: "prospector",
  lake: "fisher", river: "fisher", beach: "fisher", reef: "fisher", sea: "fisher",
  peak: "stargazer", pass: "stargazer", cliff: "stargazer", beyond: "stargazer", portal: "stargazer", arena: "stargazer",
  city: "courier",
};
export const ROLE_NAMES = Object.freeze({ forager: "Forager", prospector: "Prospector", fisher: "Fisher", stargazer: "Stargazer", courier: "Courier", shepherd: "Shepherd", cartographer: "Cartographer" });
const OUTFIT = { forager: "moss", prospector: "ember", fisher: "comet", stargazer: "void", courier: "nebula", shepherd: "solar", cartographer: "nebula" };
/** Which Alchemica a trade pays in. */
const PAYS = { forager: "fud", prospector: "fomo", fisher: "alpha", stargazer: "kek", courier: "fud", shepherd: "fud", cartographer: "alpha" };
const GREETINGS = {
  forager: ["Mind the roots, traveller. The good shards hide where the moss grows thickest.", "I have filled three baskets since the tide turned, and my feet have not touched the ground once.", "The forest gives freely to those who ask politely. I always ask politely."],
  prospector: ["Hot ground means bright shards. Cold ground means I walk on.", "They say FOMO is a feeling. Out here it is a mineral, and it burns the fingers.", "Dig where the shimmer bends the air. That is all the craft there is to it."],
  fisher: ["The water keeps its ALPHA close. One must be patient, and a little sly.", "Sit a while. The tide tells better stories than I do.", "I cast for shards, not fish. Fish have never once paid my rent."],
  stargazer: ["Look up. The Ring has turned a hair since yesterday, and nobody thanked it.", "KEK falls where the sky is thinnest. I merely stand underneath.", "I chart the lights so that the lost may borrow my certainty."],
  courier: ["Letters, parcels, rumours. If it fits in a satchel, I have carried it.", "Every road begins at the Citaadel, and I have worn most of them smooth.", "A message delivered late is merely history. I prefer news."],
  shepherd: ["The grass is honest out here. It asks nothing and keeps no ledger.", "I count the clouds when the flock is fed. Today there were eleven and a half.", "Wide land, soft wind, no walls. A gotchi could do far worse."],
  cartographer: ["Every map is a promise. I intend to keep mine, with your legs if you will lend them.", "The land moves when no one is looking. Somebody must go and look.", "I sell certainty by the cairn. Three cairns make a survey."],
};

/** Dwellers who make their home in one cell. They never move house. */
export function dwellersInCell(seed, cx, cz) {
  const out = [], roll = mix(seed ^ 0x0d3e, cx, cz, 7);
  const count = roll % 4 === 0 ? 0 : 1 + ((roll >>> 3) % 3 === 0 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const h = mix(seed ^ 0x51ab, cx * 13 + i, cz * 29 - i, 3);
    const x = cx * DWELLER_CELL + 6 + (h % (DWELLER_CELL - 12)), z = cz * DWELLER_CELL + 6 + ((h >>> 8) % (DWELLER_CELL - 12));
    const ground = footing(seed, x, z);
    if (ground === null) continue;
    const zone = zoneAt(seed, x, z, true);
    // A city draws every trade to its streets.
    const trade = zone.style === "city" ? ["courier", "forager", "prospector", "fisher"][(h >>> 13) & 3] : TRADES[zone.style] ?? "shepherd";
    const role = (h >>> 16) % 7 === 0 ? "cartographer" : trade;
    out.push({
      id: "dw:" + cx + ":" + cz + ":" + i, name: FIRST[hash(seed ^ 0x2f, x, z) % FIRST.length] + " " + LAST[hash(seed ^ 0x9d, z, x) % LAST.length], role,
      x: x + 0.5, z: z + 0.5, ground, zone: zone.id, zoneName: zone.name, tier: zone.tier, outfit: OUTFIT[role], phase: ((h >>> 5) % 628) / 100,
      greeting: GREETINGS[role][(h >>> 11) % 3],
    });
  }
  return out;
}
export function dwellersNear(seed, x, z, radius) {
  const out = [];
  for (let cx = Math.floor((x - radius) / DWELLER_CELL); cx <= Math.floor((x + radius) / DWELLER_CELL); cx++)
    for (let cz = Math.floor((z - radius) / DWELLER_CELL); cz <= Math.floor((z + radius) / DWELLER_CELL); cz++)
      for (const d of dwellersInCell(seed, cx, cz)) if (Math.hypot(d.x - x, d.z - z) <= radius) out.push(d);
  return out;
}
export function dwellerById(seed, id) {
  const m = /^dw:(-?\d{1,6}):(-?\d{1,6}):(\d)$/.exec(String(id ?? ""));
  return m ? dwellersInCell(seed, Number(m[1]), Number(m[2])).find((d) => d.id === id) ?? null : null;
}
/** Where a dweller strolls at a moment: a slow loop a few steps round the doorstep. */
export function dwellerSpot(dweller, seconds) {
  const a = seconds / 9 + dweller.phase, b = seconds / 13 + dweller.phase * 2;
  return { x: dweller.x + 2.2 * Math.sin(a), z: dweller.z + 1.8 * Math.sin(b), heading: Math.atan2(2.2 / 9 * Math.cos(a), 1.8 / 13 * Math.cos(b)) };
}

// ---- Lickquidators -----------------------------------------------------------

const SPOILS = { fud: 14, fomo: 8, alpha: 4, kek: 2 };
const LICK_PAYS = { forager: "fud", prospector: "fomo", fisher: "alpha", stargazer: "kek", courier: "fud", shepherd: "fud" };
/** Lickquidators of one cell for a tide. They prowl only the Night half (docs/GOTCHIVERSE-POUCH.md). */
export function licksInCell(seed, tide, cx, cz) {
  if (cz * LICK_CELL >= EQUATOR_Z) return [];
  const out = [], roll = mix(seed ^ 0x11c4, cx, cz, tide);
  const centre = zoneAt(seed, cx * LICK_CELL + LICK_CELL / 2, cz * LICK_CELL + LICK_CELL / 2, true);
  const count = centre.tier === 1 ? roll % 2 : centre.tier - 1 + (roll % 2);
  for (let i = 0; i < count; i++) {
    const h = mix(seed ^ 0x7e11, cx * 19 + i, cz * 23 - i, tide);
    const x = cx * LICK_CELL + 12 + (h % (LICK_CELL - 24)), z = cz * LICK_CELL + 12 + ((h >>> 8) % (LICK_CELL - 24));
    if (z >= EQUATOR_Z) continue;
    const ground = footing(seed, x, z, true), zone = zoneAt(seed, x, z, true);
    if (ground === null) continue;
    const speedy = (h >>> 16) % 3 === 0, kind = zone.style === "city" ? ["fud", "fud", "fomo", "alpha"][(h >>> 13) & 3] : LICK_PAYS[TRADES[zone.style] ?? "shepherd"];
    out.push({
      id: "lk:" + tide + ":" + cx + ":" + cz + ":" + i, kind: speedy ? "speedy" : "soldier", x: x + 0.5, z: z + 0.5, ground,
      rx: 5 + ((h >>> 18) % 5), rz: 5 + ((h >>> 21) % 5), period: speedy ? 15 + ((h >>> 24) % 6) : 28 + ((h >>> 24) % 12), phase: ((h >>> 5) % 628) / 100,
      zone: zone.id, tier: zone.tier, hits: zone.tier, spoils: { kind, amount: SPOILS[kind] * zone.tier },
    });
  }
  return out;
}
export function licksNear(seed, tide, x, z, radius) {
  if (z >= EQUATOR_Z) return [];
  const out = [];
  for (let cx = Math.floor((x - radius) / LICK_CELL); cx <= Math.floor((x + radius) / LICK_CELL); cx++)
    for (let cz = Math.floor((z - radius) / LICK_CELL); cz <= Math.floor((z + radius) / LICK_CELL); cz++)
      for (const l of licksInCell(seed, tide, cx, cz)) if (Math.hypot(l.x - x, l.z - z) <= radius) out.push(l);
  return out;
}
export function lickById(seed, id) {
  const m = /^lk:(\d{1,9}):(-?\d{1,6}):(-?\d{1,6}):(\d)$/.exec(String(id ?? ""));
  return m ? licksInCell(seed, Number(m[1]), Number(m[2]), Number(m[3])).find((l) => l.id === id) ?? null : null;
}
/** Where a Lickquidator prowls at a moment; every bonk it has taken throws it further round its beat. */
export function lickSpot(lick, seconds, leaps = 0) {
  const a = (seconds / lick.period) * Math.PI * 2 + lick.phase + leaps * LICK_LEAP;
  return { x: lick.x + lick.rx * Math.cos(a), z: lick.z + lick.rz * Math.sin(a), heading: Math.atan2(-lick.rx * Math.sin(a), lick.rz * Math.cos(a)) };
}

// ---- errands and the epic survey --------------------------------------------

const dayKey = (day) => Number(String(day).replaceAll("-", "")) || 0;
const pay = (kind, value) => Math.max(1, Math.round(value / ALCHEMICA_WEIGHT[kind]));
const ERRAND_ASK = {
  letter: (to) => "Would you carry a letter to " + to.name + "? The road is longer than my patience.",
  shoo: (need) => (need > 1 ? "Lickquidators have been at my stores again. Send " + need + " of them packing." : "A Lickquidator has been sniffing round my door. Send it packing."),
  gather: (need) => "My baskets are light this tide. Gather " + need + " shards, wherever you find them.",
  relic: () => "I dropped a keepsake down the old Guild quarry, and these old bones will not climb after it. Would you dig it up for me in the Guild’s Crystal Hunt?",
};
/** The one errand a dweller asks on a day; null for a cartographer, who sells surveys instead. */
export function errandOf(seed, dweller, day) {
  if (dweller.role === "cartographer") return null;
  const h = mix(seed ^ 0x3e7a, dayKey(day), hash(seed, dweller.x | 0, dweller.z | 0), 5), kind = PAYS[dweller.role];
  const dayHalf = dweller.z >= EQUATOR_Z;
  let type = dayHalf ? (h % 2 === 0 ? "letter" : "gather") : ["letter", "shoo", "gather"][h % 3];
  if (type === "letter") {
    // A letter never crosses the equator and avoids recipients standing inside built lots.
    const others = dwellersNear(seed, dweller.x, dweller.z, 280).filter((d) => d.id !== dweller.id && sameHalf(d.z, dweller.z) && estateSurface(d.x, d.z) !== "lot" && Math.hypot(d.x - dweller.x, d.z - dweller.z) >= 50)
      .sort((a, b) => Math.hypot(a.x - dweller.x, a.z - dweller.z) - Math.hypot(b.x - dweller.x, b.z - dweller.z)).slice(0, 3);
    const to = others[(h >>> 4) % Math.max(1, others.length)];
    if (to) {
      const far = Math.hypot(to.x - dweller.x, to.z - dweller.z);
      return { type, need: 1, to: { id: to.id, name: to.name, x: to.x, z: to.z }, ask: ERRAND_ASK.letter(to), reward: { kind, amount: pay(kind, (30 + far / 8) * dweller.tier) } };
    }
    type = "gather";
  }
  if (type === "shoo") {
    const need = dweller.tier >= 2 ? 2 : 1;
    return { type, need, to: null, ask: ERRAND_ASK.shoo(need), reward: { kind, amount: pay(kind, 40 * need * dweller.tier) } };
  }
  // One dweller in three who would ask for shards has lost a keepsake in the Guild quarry instead: any lost thing dug up in a Crystal Hunt is theirs.
  if ((h >>> 12) % 3 === 0) return { type: "relic", need: 1, to: null, ask: ERRAND_ASK.relic(), reward: { kind, amount: pay(kind, 48 * dweller.tier) } };
  return { type: "gather", need: 6, to: null, ask: ERRAND_ASK.gather(6), reward: { kind, amount: pay(kind, 36 * dweller.tier) } };
}
/** Three cairns of a cartographer's survey for a day, on dry land a walk away. */
export function surveyOf(seed, dweller, day, tier = 3) {
  const h = mix(seed ^ 0x6a11, dayKey(day), hash(seed, dweller.x | 0, dweller.z | 0), 9), marks = [];
  for (let n = 0; n < 3; n++) {
    for (let attempt = 0; attempt < 8 && marks.length === n; attempt++) {
      const angle = ((h % 628) / 100) + n * 2.094 + attempt * 0.37, far = 130 + ((h >>> (8 + n * 4)) % 160) - attempt * 9;
      const x = Math.floor(dweller.x + Math.cos(angle) * far), z = Math.floor(dweller.z + Math.sin(angle) * far);
      const ground = footing(seed, x, z, true);
      if (ground !== null && sameHalf(z, dweller.z) && zoneAt(seed, x, z, true).tier <= tier) marks.push({ n, x: x + 0.5, z: z + 0.5, ground, name: ["First cairn", "Second cairn", "Third cairn"][n] });
    }
  }
  const scale = dweller.tier;
  return marks.length === 3 ? { marks, reward: { fud: 180 * scale, fomo: 60 * scale, alpha: 17 * scale, kek: 3 * scale } } : null;
}

// ---- the explorer's side: state, view and actions ---------------------------

/** Today's notebook of an explorer: gifts, errands, bonks and the survey in hand (a paid survey survives midnight). */
function book(p, day, tide) {
  if (p.wild?.day !== day) p.wild = { day, gifts: {}, done: {}, errands: 0, errand: p.wild?.errand?.day === day ? p.wild.errand : null, epic: p.wild?.epic ?? null, epics: 0, licks: p.wild?.licks ?? {} };
  for (const id of Object.keys(p.wild.licks)) if (Number(id.split(":")[1]) < tide - 1) delete p.wild.licks[id];
  return p.wild;
}
const near = (r, at, reach) => !!r && Math.hypot(r.x - at.x, r.z - at.z) <= reach;
const grant = (p, reward) => { for (const k of ALCHEMICA) if (reward[k]) p.alchemica[k] += reward[k]; };
const spoken = (reward) => ALCHEMICA.filter((k) => reward[k]).map((k) => "+" + reward[k] + " " + k.toUpperCase()).join(", ");

/** Pays the errand in hand and closes it for the day. */
function finishErrand(p) {
  const errand = p.wild.errand, reward = { [errand.reward.kind]: errand.reward.amount };
  grant(p, reward);
  p.wild.done[errand.from] = 1; p.wild.errands++; p.wild.errand = null;
  return { reward, message: "Errand done for " + errand.name + ": " + spoken(reward) + "." };
}
/** Called when a shard is gathered ("gather"), a Lickquidator banished ("shoo") or a lost thing dug up in a Crystal Hunt ("relic"): an errand in hand may be finished by it. */
export function errandProgress(p, what) {
  const errand = p.wild?.errand;
  if (!errand || errand.type !== what) return null;
  errand.have = Math.min(errand.need, errand.have + 1);
  return errand.have < errand.need ? null : finishErrand(p);
}

/** Gotchis this explorer set free from the Warden's cage (Portal Run, a Guild game) wait in the Guild yard: the latest few, each once. */
export const GUESTS = 8;
const guestsOf = (p) => [...new Set((p.freed ?? []).map((one) => one.name).reverse())].slice(0, GUESTS).reverse();

export function wildView(w, p, h, r, ctx) {
  const b = book(p, ctx.day, ctx.tide);
  if (h.south) return { day: ctx.day, tide: ctx.tide, here: null, gifts: { left: 0 }, errands: { left: 0, active: null, done: [] }, epic: null, epicFee: EPIC_FEE, surveys: { left: 0 }, licks: {}, guests: [] };
  const here = r ? dwellersNear(h.seed, r.x, r.z, TALK_REACH).sort((a, c) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(c.x - r.x, c.z - r.z))[0] ?? null : null;
  const offer = here && errandOf(h.seed, here, ctx.day);
  return {
    day: ctx.day, tide: ctx.tide,
    here: here && {
      ...here, roleName: ROLE_NAMES[here.role], greeted: !!b.gifts[here.id],
      errand: offer && { ...offer, state: b.done[here.id] ? "done" : b.errand?.from === here.id ? "active" : b.errand ? "busy" : b.errands >= DAILY_ERRANDS ? "rested" : "open" },
      delivery: b.errand?.type === "letter" && b.errand.to.id === here.id,
      survey: here.role === "cartographer" ? { fee: EPIC_FEE, state: b.epic ? (b.epic.from === here.id ? "active" : "busy") : b.epics > 0 ? "rested" : ctx.tier < here.tier ? "sealed" : "open", reward: surveyOf(h.seed, here, ctx.day, ctx.tier)?.reward ?? null } : null,
    },
    gifts: { left: Math.max(0, DAILY_GIFTS - Object.keys(b.gifts).length) },
    errands: { left: Math.max(0, DAILY_ERRANDS - b.errands), active: b.errand, done: Object.keys(b.done) },
    epic: b.epic, epicFee: EPIC_FEE, surveys: { left: Math.max(0, 1 - b.epics) },
    licks: b.licks, guests: guestsOf(p),
  };
}

/**
 * One bonk on a Lickquidator. The caller counts a banishment against the day's satchel.
 * ctx.spot tells where a hunting Lickquidator stands, ctx.bonked throws a hunter back to its beat,
 * ctx.banished hands back what a banished one had swallowed (gotchiverse-pouch.mjs).
 */
export function bonk(p, h, r, id, ctx) {
  const lick = lickById(h.seed, id), b = book(p, ctx.day, ctx.tide);
  assert(lick && !h.south && Number(String(id).split(":")[1]) >= ctx.tide - 1, "That Lickquidator has slunk away with the tide.", 404);
  const mark = (b.licks[id] ??= { hits: 0, at: 0, gone: false });
  const reply = (gained, message) => ({ id, hits: mark.hits, need: lick.hits, gone: mark.gone, gained, message, alchemica: p.alchemica });
  if (mark.gone) return reply(null, "Already banished.");
  assert(ctx.tier >= lick.tier, "This Lickquidator prowls Tier " + lick.tier + " land. It shrugs off your bonk.", 403);
  assert(ctx.now - mark.at >= 450, "Catch your breath between bonks.", 409);
  const spot = ctx.spot?.(lick, mark.hits) ?? lickSpot(lick, ctx.now / 1000, mark.hits);
  assert(near(r, spot, BONK_REACH) && Math.abs(r.y - lick.ground) <= 8, "Get closer to the Lickquidator.", 409);
  mark.hits++; mark.at = ctx.now;
  ctx.bonked?.(lick);
  if (mark.hits < lick.hits) return reply(null, "Bonk! It leaps away. " + (lick.hits - mark.hits) + " more to go.");
  mark.gone = true;
  let message = "The Lickquidator pops out of the realm.", gained = null;
  if (ctx.room()) { gained = { [lick.spoils.kind]: lick.spoils.amount }; grant(p, gained); message += " " + spoken(gained) + "."; }
  else message += " Your satchel is full, so its spoils stay in the grass.";
  const back = ctx.banished?.(lick);
  if (back) message += " " + back;
  const errand = errandProgress(p, "shoo");
  if (errand) message += " " + errand.message;
  return reply(gained, message);
}

export function wildAction(w, p, h, r, cmd, a, ctx) {
  assert(!h.south, "The dwellers keep to the charted world. The frontier is silent.", 409);
  const b = book(p, ctx.day, ctx.tide);
  if (cmd === "wild-epic-mark") {
    const epic = b.epic, mark = epic?.marks.find((m) => m.n === Number(a?.n));
    assert(mark, "No such cairn in your survey.", 404);
    if (mark.done) return "Already marked.";
    assert(near(r, mark, MARK_REACH), "Walk up to the cairn.", 409);
    mark.done = true;
    const left = epic.marks.filter((m) => !m.done).length;
    if (left) return mark.name + " marked. " + left + " to go.";
    grant(p, epic.reward);
    b.epic = null;
    return "The survey is complete, and " + epic.name + " will be insufferable about it for a week. " + spoken(epic.reward) + ".";
  }
  if (cmd === "wild-errand-drop") {
    assert(b.errand, "You carry no errand.", 409);
    b.errand = null;
    return "You set the errand down. It may be asked again today.";
  }
  const dweller = dwellerById(h.seed, a?.id);
  assert(dweller, "Nobody by that name lives here.", 404);
  assert(near(r, dweller, TALK_REACH), "Walk up to " + dweller.name + " first.", 409);
  if (cmd === "wild-talk") {
    const lines = [];
    if (b.errand?.type === "letter" && b.errand.to.id === dweller.id) {
      const sender = b.errand.name;
      lines.push("“A letter, for me? From " + sender + ", of all gotchis.” " + finishErrand(p).message);
    }
    if (!b.gifts[dweller.id] && Object.keys(b.gifts).length < DAILY_GIFTS) {
      const kind = PAYS[dweller.role], gift = { [kind]: pay(kind, 8 * dweller.tier) };
      b.gifts[dweller.id] = 1; grant(p, gift);
      lines.push("“" + dweller.greeting + "” A small gift changes hands: " + spoken(gift) + ".");
    } else if (!lines.length) lines.push("“" + dweller.greeting + "”");
    return lines.join(" ");
  }
  if (cmd === "wild-errand") {
    const offer = errandOf(h.seed, dweller, ctx.day);
    assert(offer, dweller.name + " has surveys to sell, not errands to give.", 409);
    assert(!b.done[dweller.id], dweller.name + " has nothing more to ask today.", 409);
    assert(!b.errand, "Finish the errand you carry first.", 409);
    assert(b.errands < DAILY_ERRANDS, "Three errands make a day. Rest your feet until tomorrow.", 409);
    b.errand = { day: ctx.day, from: dweller.id, name: dweller.name, type: offer.type, need: offer.need, have: 0, to: offer.to, reward: offer.reward };
    return offer.type === "letter" ? "You tuck the letter away. " + offer.to.name + " waits for it."
      : offer.type === "shoo" ? "You roll your shoulders. Somewhere a Lickquidator feels uneasy."
      : offer.type === "relic" ? "You promise to dig. The Guild quarry keeps the keepsake somewhere below."
      : "You take the empty basket. Six shards will fill it.";
  }
  if (cmd === "wild-epic-buy") {
    assert(dweller.role === "cartographer", "Only a cartographer sells surveys.", 409);
    assert(ctx.tier >= dweller.tier, "This survey crosses Tier " + dweller.tier + " land.", 403);
    assert(!b.epic, "Finish the survey you carry first.", 409);
    assert(b.epics < 1, "One survey a day keeps the maps honest. Come back tomorrow.", 409);
    const survey = surveyOf(h.seed, dweller, ctx.day, ctx.tier);
    assert(survey, "The land around here will not hold a cairn today.", 409);
    assert((p.balance ?? 0) >= EPIC_FEE, "The survey costs " + EPIC_FEE + " QGOLD.", 409);
    // The fee is never destroyed: it returns to the treasury that funds tomorrow's rewards.
    p.balance -= EPIC_FEE; w.treasury = (w.treasury ?? 0) + EPIC_FEE;
    w.receipts.push({ id: "survey:" + ctx.day + ":" + p.id, player: p.id, amount: -EPIC_FEE, source: "survey", date: ctx.day, status: "confirmed locally" });
    b.epics++;
    b.epic = { day: ctx.day, from: dweller.id, name: dweller.name, marks: survey.marks.map((m) => ({ ...m, done: false })), reward: survey.reward };
    return "The Long Survey is yours. Three cairns wait out in the land; touch each one and the map is made.";
  }
  assert(false, "Unknown action in the wild.", 404);
}
