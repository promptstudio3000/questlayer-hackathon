import type { Alchemica } from "./gotchiverse-finds.mjs";
import type { SiegeBonus, SiegeSetup } from "./siege-game.mjs";
type Purse = Record<Alchemica, number>;
export type BattlePhase = "calm" | "warning" | "open" | "over";
export type WorkId = "wall" | "towers" | "shield";
export type BattleWorks = { levels: Record<WorkId, number>; cost: Purse; bonus: Required<SiegeBonus> & { purse: Purse } };
export type BattleRaid = { key: string; start: number; end: number; warn: number; early?: boolean };
export type BattleResult = {
  key: string; at: number; holds: boolean; gates: number; held: number; pot: number; paid: number; rolled: number;
  works: Record<WorkId, number> | null; shares: Record<string, { points: number; qgold: number }>;
};
/** What the satchel, the games sheet and the HUD show of the Great Battle. */
export type BattleView = {
  phase: BattlePhase; key: string; start: number; end: number; warn: number; early: boolean;
  fund: number; chest: Purse; works: { levels: Record<WorkId, number>; bonus: BattleWorks["bonus"]; fixed: boolean; rules: Record<WorkId, { cost: Purse; max: number }> };
  atHall: boolean; simulated: boolean; canSummon: boolean;
  mine: { defended: boolean; finished: boolean; waves: number; held: boolean; hearts: number; score: number; gifts: Purse; points: number };
  round: { id: string; seed: number; setup: SiegeSetup; endsAt: number } | null;
  last: { key: string; at: number; holds: boolean; gates: number; held: number; pot: number; paid: number; rolled: number; mine: { points: number; qgold: number } | null; seen: boolean } | null;
  /** The last gate this explorer finished, as the server replayed it (a raid called early is counted at once). */
  gate: { key: string; id: string; waves: number; held: boolean; hearts: number; score: number } | null;
  /** Until when the wild beacons are dark, or 0. */
  dark: number;
};
export const BATTLE: Readonly<{
  zone: string; weekday: number; hour: number; minute: number; windowMs: number; warnMs: number; graceMs: number; darkMs: number;
  fundShare: number; wavePoints: number; heldPoints: number; undefendedFalls: boolean; kept: number;
}>;
export const WORKS: Readonly<Record<WorkId, { name: string; cost: Partial<Purse>; max: number; purse?: Partial<Purse> }>>;
export const DARK_NOTE: string;
export function weightOf(amounts: Partial<Purse> | undefined): number;
export function nextRaid(now: number): BattleRaid;
export function lastRaid(now: number): BattleRaid;
export function raidFor(w: unknown, now: number): BattleRaid;
export function fundShareOf(total: number): number;
export function fundBattle(w: unknown, amount: number): void;
export function worksOf(chest: Partial<Purse> | undefined): BattleWorks;
export function settleRaid(w: unknown, raid: BattleRaid, source: unknown, now: number): BattleResult;
export function settleBattle(w: unknown, now: number, source: unknown): void;
export function beaconsDark(w: unknown): number;
export function battleView(w: unknown, p: unknown, h: unknown, r: unknown, now: number, source: unknown): BattleView;
export function battleAction(w: unknown, p: unknown, h: unknown, r: unknown, cmd: string, a: unknown, now: number, source: unknown): string;
export function verdict(result: BattleResult, id: string): string;
