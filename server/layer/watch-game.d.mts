import type { Alchemica } from "./gotchiverse-finds.mjs";
export type WatchPurse = Record<Alchemica, number>;
export type WatchCost = Partial<WatchPurse>;
export type TowerType = "thrower" | "burner";
export type FoeType = "lickling" | "lick" | "runner" | "brute" | "king";
export type WatchCause = "dawn" | "fallen";
export type TowerLevel = { cost: WatchCost; damage: number; every: number; reach: number; blast: number };
export type WatchSpot = [number, number];
export type WatchField = { seed: number; lane: WatchSpot[]; end: number; index: Int16Array };
export type WatchTower = { cell: number; type: TowerType; level: number; cool: number; spent: WatchPurse; at: WatchSpot };
export type WatchFoe = { id: number; foe: FoeType; hp: number; max: number; pos: number; slow: number; gone?: boolean };
/** ["t", cell] thrower, ["b", cell] burner, ["u", cell] sharpen, ["s", cell] dismiss, ["z", quarter] spirit bolt, ["n"] call the wave. */
export type WatchOrder = ["t" | "b" | "u" | "s" | "z", number] | ["n"];
export type WatchRecord = [number, "t" | "b" | "u" | "s" | "z", number] | [number, "n"];
export type WatchRun = {
  field: WatchField; tick: number; hearts: number; chest: WatchPurse; towers: Map<number, WatchTower>; foes: WatchFoe[]; serial: number;
  wave: number; held: number; resting: boolean; nextAt: number; waveAt: number; queue: [number, FoeType][];
  boltAt: number; pay: WatchPurse; points: number; kills: number; over: WatchCause | null;
};
export type WatchEvent =
  | { type: "wave"; wave: number }
  | { type: "leak"; foe: FoeType; hearts: number }
  | { type: "shot"; cell: number; tower: TowerType; at: WatchSpot; blast: number }
  | { type: "kill"; foe: FoeType; at: WatchSpot; spoil: WatchPurse }
  | { type: "held"; wave: number; pay: WatchCost }
  | { type: "over"; cause: WatchCause }
  | { type: "bolt"; at: WatchSpot }
  | { type: "raise" | "sharpen"; cell: number; tower: TowerType; level: number }
  | { type: "dismiss"; cell: number };
export type WatchResult = { cause: WatchCause; waves: number; hearts: number; kills: number; ticks: number; score: number; kept: WatchPurse; lost: WatchPurse };
export const WATCH: Readonly<{
  cols: number; rows: number; tickMs: number; hearts: number; waves: number; firstTicks: number; restTicks: number;
  boltTicks: number; boltDamage: number; boltGrowth: number; boltReach: number; slowTicks: number; growth: number; topLevel: number;
}>;
export const WATCH_KINDS: readonly Alchemica[];
export const WATCH_CHEST: Readonly<WatchPurse>;
export const TOWERS: Readonly<Record<TowerType, { name: string; levels: readonly TowerLevel[] }>>;
export const FOES: Readonly<Record<FoeType, { name: string; hp: number; pace: number; armour: number; bite: number; points: number }>>;
export const WAVES: readonly (readonly [FoeType, number, number, number])[][];
export const WAVE_PAY: readonly WatchCost[];
export function dawnBonus(hearts: number): number;
export function createField(seed: number): WatchField;
export function spotAt(field: WatchField, pos: number): WatchSpot;
export function waveSchedule(wave: number): [number, FoeType][];
export function spoilOf(seed: number, id: number, foe: FoeType): WatchPurse;
export function createRun(seed: number): WatchRun;
export function refundOf(tower: WatchTower): WatchPurse;
export function costOf(run: WatchRun, order: WatchOrder): WatchCost | null;
export function canOrder(run: WatchRun, order: WatchOrder): boolean;
export function boltDamage(run: WatchRun): number;
export function order(run: WatchRun, command: WatchOrder): WatchEvent[] | null;
export function step(run: WatchRun): WatchEvent[];
export function resultOf(run: WatchRun): WatchResult;
export function encodeOrders(orders: readonly WatchRecord[]): string;
export function parseOrders(text: unknown): WatchRecord[] | null;
export function replay(seed: number, orders: readonly WatchRecord[]): WatchResult | null;
