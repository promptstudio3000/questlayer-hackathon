#!/usr/bin/env node
// Measures the hunt of the Gotchiverse layer (docs/GOTCHIVERSE-POUCH.md): explorers gather in
// Tier 2 or Tier 3 land of the Night half for an hour while the real rules of
// server/layer/gotchiverse-pouch.mjs hunt them, one position sample every 0.7 s, as the
// presence check sends them. Four kinds of explorer:
//
//   careless  never looks round and walks on to the next shard
//   average   walks on while hunted, and runs for four seconds from a glowing tongue, half a second
//             after the answer that shows it (a hand's reaction and the trip back from the server)
//   fighter   turns on every hunter and bonks it until it is banished
//   runner    runs everywhere, and away from any hunter
//
// Usage: node scripts/simulate-gotchiverse-hunt.mjs [--tier=2] [--hours=24] [--minutes=60]
// Prints falls per hour and how much of what was gathered is still in the pouch at the end.
import { pathToFileURL } from "node:url";
import { BONK_TOUCH, licksNear } from "../server/layer/gotchiverse-wild.mjs";
import { TIDE_MS, zoneTiers } from "../server/layer/gotchiverse-finds.mjs";
import { carriedOf, huntBonked, huntSpot, huntStep, huntView, huntingGround, reclaim } from "../server/layer/gotchiverse-pouch.mjs";
import { FIELD_RUN, FIELD_WALK } from "../server/layer/field-pace.mjs";
import { DEFAULT_LAYER, layerById } from "../server/layer/layers.mjs";

export const PROFILES = Object.freeze(["careless", "average", "fighter", "runner"]);
const EVERY = 700, SUBSTEPS = 7, FLEE_MS = 4000, REACT_MS = 500, SHARD_MS = 18_000, PICK_MS = 2000, WAKE_WALK_MS = 30_000;
// One shard in four of each kind, worth FUD 2, FOMO 2, ALPHA 1, KEK 1 (the satchel of a day in about an hour).
const SHARDS = [["fud", 2], ["fomo", 2], ["alpha", 1], ["kek", 1]];
const total = (amounts) => Object.values(amounts).reduce((n, v) => n + v, 0);

function random(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
}

/**
 * One session of `minutes` for one kind of explorer of `tier`, gathering in land of that tier.
 * Returns counts and the Alchemica gathered, still carried and held by a Lickquidator at the end.
 */
export function simulateHunt({ profile, tier = 2, minutes = 60, tide = 1000, seed = layerById(DEFAULT_LAYER).seed, roll = 1 }) {
  const rand = random(roll * 7919 + tide);
  const zones = zoneTiers().filter((z) => z.tier === tier && huntingGround(seed, z.x, z.z) === tier);
  if (!zones.length) throw new Error("No hunting ground of tier " + tier + ".");
  const zone = zones[Math.floor(rand() * zones.length)];
  const waypoint = () => {
    for (let i = 0; i < 200; i++) {
      const a = rand() * Math.PI * 2, r = 20 + rand() * 140, x = zone.x + r * Math.cos(a), z = zone.z + r * Math.sin(a);
      if (huntingGround(seed, x, z) === tier) return { x, z };
    }
    return { x: zone.x, z: zone.z };
  };
  const p = { alchemica: { fud: 0, fomo: 0, alpha: 0, kek: 0 }, banked: { fud: 0, fomo: 0, alpha: 0, kek: 0 } };
  const marks = {}, ctx = { seed, tide, tier, marks }, seen = new Set();
  const out = { profile, tier, minutes, falls: 0, licks: 0, hunts: 0, bonks: 0, banished: 0, reclaimed: 0, gathered: 0, carried: 0, swallowed: 0 };
  let at = tide * TIDE_MS + 60_000 + Math.floor(rand() * 3_600_000);
  const end = at + minutes * 60_000;
  let pos = waypoint(), goal = waypoint(), flee = null, pause = 0, shard = 0, nextShard = at + SHARD_MS;
  for (; at < end; at += EVERY) {
    const hunters = huntView(p, ctx, at).hunters;
    for (const h of hunters) { const key = h.id + "@" + p.hunt.hunters[h.id].since; if (!seen.has(key)) { seen.add(key); out.hunts++; } }
    const near = hunters.reduce((best, h) => (!best || Math.hypot(h.x - pos.x, h.z - pos.z) < Math.hypot(best.x - pos.x, best.z - pos.z) ? h : best), null);
    if (near && profile === "runner" && !flee) flee = { from: near, start: at, until: at + FLEE_MS };
    else if (near && profile === "average" && near.tell !== null && !flee) flee = { from: near, start: at + REACT_MS, until: at + REACT_MS + FLEE_MS };
    for (let s = 0; s < SUBSTEPS; s++) {
      const t = at + (s * EVERY) / SUBSTEPS;
      let speed = profile === "runner" ? FIELD_RUN : FIELD_WALK, target = goal;
      if (near && profile === "fighter") { target = near; speed = FIELD_RUN; }
      if (flee && t >= flee.until) flee = null;
      if (flee && t >= flee.start) {
        const fx = pos.x - flee.from.x, fz = pos.z - flee.from.z, fd = Math.hypot(fx, fz) || 1;
        target = { x: pos.x + (fx / fd) * 50, z: pos.z + (fz / fd) * 50 }; speed = FIELD_RUN;
      }
      if (pause > at && !near) speed = 0;
      const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz), stride = (speed * EVERY) / 1000 / SUBSTEPS;
      if (d > 0.01) {
        const k = Math.min(1, stride / d), next = { x: pos.x + dx * k, z: pos.z + dz * k };
        // A gatherer turns back at the edge of the land; a fighter or a fleeing gotchi does not look.
        if (huntingGround(seed, next.x, next.z) === tier || profile === "fighter" || flee) pos = next; else goal = waypoint();
      }
      // The browser bonks every Lickquidator the gotchi touches, hunting or on its beat.
      for (const lick of licksNear(seed, tide, pos.x, pos.z, 30)) {
        if (lick.tier !== tier || marks[lick.id]?.gone) continue;
        const spot = huntSpot(p, lick, t, marks[lick.id]?.hits ?? 0);
        if (Math.hypot(spot.x - pos.x, spot.z - pos.z) > BONK_TOUCH) continue;
        const mark = (marks[lick.id] ??= { hits: 0, gone: false });
        mark.hits++; out.bonks++;
        if (mark.hits >= lick.hits) { mark.gone = true; out.banished++; if (reclaim(p, lick.id, tide)) out.reclaimed++; }
        huntBonked(p, lick.id, t);
      }
    }
    if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 1) { goal = waypoint(); pause = at + PICK_MS; }
    if (at >= nextShard) { const [kind, amount] = SHARDS[shard++ % 4]; p.alchemica[kind] += amount; out.gathered += amount; nextShard += SHARD_MS; }
    const step = huntStep(p, { x: pos.x, z: pos.z, at }, ctx);
    out.licks += step.licks;
    // A fallen gotchi wakes in a ward and walks back out before it gathers again.
    if (step.fell) { out.falls++; pos = waypoint(); goal = waypoint(); flee = null; at += WAKE_WALK_MS; nextShard += WAKE_WALK_MS; }
  }
  out.carried = total(carriedOf(p));
  out.swallowed = p.spill ? total(p.spill.loot) : 0;
  return out;
}

/** Sums `hours` sessions of an hour for each kind of explorer. */
export function measure({ tier = 2, hours = 24, minutes = 60 } = {}) {
  return PROFILES.map((profile) => {
    const sum = { profile, tier, hours: (hours * minutes) / 60, falls: 0, licks: 0, hunts: 0, bonks: 0, banished: 0, reclaimed: 0, gathered: 0, carried: 0, swallowed: 0, worst: 0 };
    for (let i = 0; i < hours; i++) {
      const one = simulateHunt({ profile, tier, minutes, tide: 1000 + i, roll: i + 1 });
      for (const key of ["falls", "licks", "hunts", "bonks", "banished", "reclaimed", "gathered", "carried", "swallowed"]) sum[key] += one[key];
      sum.worst = Math.max(sum.worst, one.falls);
    }
    return sum;
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const arg = (name, fallback) => Number(process.argv.find((a) => a.startsWith("--" + name + "="))?.split("=")[1] ?? fallback);
  const tier = arg("tier", 2), hours = arg("hours", 24), minutes = arg("minutes", 60);
  console.log("Tier " + tier + " explorers in Tier " + tier + " land, " + hours + " sessions of " + minutes + " minutes");
  for (const r of measure({ tier, hours, minutes })) {
    const per = (n) => (n / r.hours).toFixed(1);
    console.log(r.profile.padEnd(9), "falls/h " + per(r.falls), "| worst session " + r.worst, "| hunts/h " + per(r.hunts), "| licks/h " + per(r.licks), "| banished/h " + per(r.banished),
      "| kept " + Math.round((100 * r.carried) / r.gathered) + "%", "| held by a Lickquidator " + Math.round((100 * r.swallowed) / r.gathered) + "%");
  }
}
