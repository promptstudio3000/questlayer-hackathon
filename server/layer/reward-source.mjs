// Where a layer's QGOLD comes from. QGOLD is only ever paid out of one treasury:
// the day's yield budget. The local Gotchiverse has no chain, so it plays against
// a simulated budget behind the same interface; the live game supplies an adapter
// over the map-rewards ledger (server/map-rewards/budget.mjs) and the staker gates
// (server/staker-gates.mjs). Nothing in the layer may mint QGOLD on its own.
//
// interface RewardSource {
//   id: string; live: boolean; label: string
//   dailyBudget(day): number          whole QGOLD the layer may hand out that day:
//                                     its LAYER_SHARE of the treasury's yield, nothing more
//   tierOf(player): 1 | 2 | 3         staking tier of an explorer
//   credit(player, amount, receipt)   books a confirmed payout
// }

/**
 * The layer's own share of the treasury's QGOLD yield (owner's decision, 21 Nov 2026).
 * The GPS game keeps its own share; who steers this one (a DAO, later) is not built.
 */
export const LAYER_SHARE = 0.1;

/** Local simulation: a pretend treasury yield, of which the layer receives its share, and a tier the tester sets by hand. */
export function simulatedRewardSource(env = process.env) {
  return {
    id: "simulated",
    live: false,
    label: "Local simulation",
    /** Whole QGOLD the pretend treasury yields in a day (GOTCHI_SIM_YIELD). */
    treasuryYield() {
      const all = Number(env.GOTCHI_SIM_YIELD ?? 800);
      return Number.isSafeInteger(all) && all >= 0 ? all : 800;
    },
    dailyBudget() {
      return Math.floor(this.treasuryYield() * LAYER_SHARE);
    },
    tierOf(player) {
      return [1, 2, 3].includes(player?.simTier) ? player.simTier : 1;
    },
    credit(player, amount) {
      player.balance += amount;
    },
  };
}
