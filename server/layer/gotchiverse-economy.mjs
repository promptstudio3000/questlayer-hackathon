// Alchemica economy of the Gotchiverse layer (docs/GOTCHIVERSE-ECONOMY.md).
//
// Alchemica (FUD, FOMO, ALPHA, KEK) is the layer's own currency: earned by play,
// spent on the field kit and on offerings; quests and games pay it out. QGOLD stays the one
// currency backed by yield. The layer never mints it; it only routes the day's
// budget from the reward source:
//   - QGOLD rain: single coins anyone may find (gotchiverse-finds.mjs)
//   - the offering pot: shared each day between explorers who burned Alchemica at
//     an altar, in proportion to the square root of their offering
//   - fees: higher kit levels cost a little QGOLD, which returns to the treasury
import { assert } from "../domain.mjs";
import { fieldSites } from "./gotchiverse-world.mjs";
import { atAltarStop, altarDesk } from "./great-altar.mjs";
import { ALCHEMICA, ALCHEMICA_WEIGHT, DAILY_FINDS } from "./gotchiverse-finds.mjs";

/** Field kit: each level costs Alchemica; later levels also return a QGOLD fee to the treasury. */
export const KIT = Object.freeze({
  magnet: { name: "Shard magnet", effect: "Shards leap to you from further away.", levels: [{ fud: 60, fomo: 20 }, { fud: 200, fomo: 80, alpha: 20, qgold: 1 }, { fud: 600, fomo: 250, alpha: 80, kek: 10, qgold: 2 }] },
  pockets: { name: "Deep pockets", effect: "Forty more shards fit in your satchel each day.", levels: [{ fud: 80, alpha: 10 }, { fud: 250, alpha: 40, kek: 5, qgold: 1 }, { fud: 700, alpha: 120, kek: 20, qgold: 2 }] },
  compass: { name: "Coin compass", effect: "Your compass leans towards the nearest QGOLD coin.", levels: [{ fomo: 60, alpha: 30, kek: 8 }] },
});
const points = (gift) => ALCHEMICA.reduce((sum, k) => sum + (gift[k] ?? 0) * ALCHEMICA_WEIGHT[k], 0);
const nearAltar = (h, r) => !!r && !h.south && (atAltarStop(r, altarDesk) || fieldSites(h.seed, false).some((s) => s.kind === "altar" && Math.hypot(r.x - s.x, r.z - s.z) <= 7));

/** Pays out every finished day's offering pot. Runs before any request of a new day is served. */
export function settleOfferings(w, today, source) {
  for (const [day, budget] of Object.entries(w.days)) {
    if (day >= today || budget.offeringSettled || !budget.offerings) continue;
    budget.offeringSettled = true;
    const givers = Object.entries(budget.offerings).filter(([id, value]) => value > 0 && w.players[id]);
    const total = givers.reduce((sum, [, value]) => sum + Math.sqrt(value), 0);
    if (!total || !budget.offeringPot) continue;
    budget.offeringPaid = {};
    for (const [id, value] of givers) {
      const amount = Math.floor((budget.offeringPot * Math.sqrt(value)) / total);
      if (!amount) continue;
      source.credit(w.players[id], amount, { id: "offering:" + day + ":" + id, source: "offering" });
      budget.offeringPaid[id] = amount;
      w.receipts.push({ id: "offering:" + day + ":" + id, player: id, amount, source: "offering", date: day, status: source.live ? "confirmed" : "confirmed locally" });
    }
  }
}

export function economyView(w, p, h, r, budget, source, today) {
  const tier = source.tierOf(p), mine = budget.offerings?.[p.id] ?? 0;
  const total = Object.values(budget.offerings ?? {}).reduce((sum, value) => sum + Math.sqrt(value), 0);
  const yesterday = Object.keys(w.days).filter((d) => d < today).sort().at(-1);
  return {
    tier, simulated: !source.live, source: source.label,
    cap: DAILY_FINDS[tier] + (p.kit.pockets ?? 0) * 40, found: p.finds?.day === today ? p.finds.count : 0,
    offering: {
      pot: budget.offeringPot ?? 0, mine, share: total ? Math.sqrt(mine) / total : 0, atAltar: nearAltar(h, r),
      last: yesterday ? { day: yesterday, pot: w.days[yesterday].offeringPot ?? 0, paid: w.days[yesterday].offeringPaid?.[p.id] ?? 0 } : null,
    },
    rain: { total: budget.rain ?? 0, left: Object.keys(budget.slots).filter((k) => k.startsWith("rain") && !budget.claimed[k]).length },
    kit: Object.entries(KIT).map(([id, item]) => ({ id, name: item.name, effect: item.effect, level: p.kit[id] ?? 0, max: item.levels.length, next: item.levels[p.kit[id] ?? 0] ?? null })),
    treasury: w.treasury ?? 0,
  };
}

export function economyAction(w, p, h, r, budget, source, today, cmd, a) {
  if (cmd === "economy-offer") {
    assert(nearAltar(h, r), "Carry your Alchemica to an altar: the Shard Foundry or the Great Altar.", 409);
    const gift = {};
    for (const k of ALCHEMICA) {
      const n = Number(a[k] ?? 0);
      assert(Number.isSafeInteger(n) && n >= 0 && n <= p.alchemica[k], "You do not carry that much " + k.toUpperCase() + ".", 409);
      gift[k] = n;
    }
    const value = points(gift);
    assert(value > 0, "Choose what to offer.", 409);
    for (const k of ALCHEMICA) p.alchemica[k] -= gift[k];
    (budget.offerings ??= {})[p.id] = (budget.offerings[p.id] ?? 0) + value;
    return "The altar drinks your offering. Your share of tomorrow’s QGOLD has grown.";
  }
  if (cmd === "economy-craft") {
    const item = Object.hasOwn(KIT, a.item) ? KIT[a.item] : null;
    assert(item, "Unknown field kit part.", 404);
    const level = p.kit[a.item] ?? 0, cost = item.levels[level];
    assert(cost, item.name + " is already complete.", 409);
    for (const k of ALCHEMICA) assert((cost[k] ?? 0) <= p.alchemica[k], "Not enough " + k.toUpperCase() + " for " + item.name + ".", 409);
    assert((cost.qgold ?? 0) <= p.balance, "This level also asks " + cost.qgold + " QGOLD for the treasury.", 409);
    for (const k of ALCHEMICA) p.alchemica[k] -= cost[k] ?? 0;
    if (cost.qgold) {
      // A fee is never destroyed: it returns to the treasury that funds tomorrow's rewards.
      p.balance -= cost.qgold;
      w.treasury = (w.treasury ?? 0) + cost.qgold;
      w.receipts.push({ id: "kit:" + a.item + ":" + (level + 1) + ":" + p.id, player: p.id, amount: -cost.qgold, source: "kit", date: today, status: source.live ? "confirmed" : "confirmed locally" });
    }
    p.kit[a.item] = level + 1;
    return item.name + " forged" + (item.levels.length > 1 ? " to level " + (level + 1) : "") + ".";
  }
  if (cmd === "economy-sim-tier") {
    assert(!source.live, "Tiers follow your stake.", 409);
    assert([1, 2, 3].includes(a.tier), "Choose Tier 1, 2 or 3.", 409);
    p.simTier = a.tier;
    return "Simulated stake set to Tier " + a.tier + ".";
  }
  assert(false, "Unknown economy action.", 404);
}
