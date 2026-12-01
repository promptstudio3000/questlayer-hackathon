import type { Alchemica } from "./gotchiverse-finds.mjs";
export type SiegePurse = Record<Alchemica, number>;
export type SiegeCost = Partial<SiegePurse>;
export type SiegeTowerType = "thrower" | "burner" | "prism" | "chime";
export type SiegeFoeType = "lickling" | "lick" | "runner" | "brute" | "flyer" | "hidden" | "healer" | "splitter" | "king";
export type SiegeCause = "dawn" | "fallen";
export type SiegeSpot = [number, number];
export type SiegeTowerLevel = { cost: SiegeCost; damage: number; every: number; reach: number; blast: number; slow?: number; sight?: number; boost?: number };
export type SiegeTower = { cell: number; type: SiegeTowerType; level: number; cool: number; spent: SiegePurse; at: SiegeSpot };
export type SiegeFoe = {
  id: number; foe: SiegeFoeType; wave: number; hp: number; max: number; x: number; z: number; from: number; to: number;
  slow: number; fly: boolean; hidden: boolean; seen: boolean; mendAt: number;
};
export type SiegeBonus = { hearts?: number; purse?: SiegeCost; shield?: number };
export type SiegeSetup = { bank?: SiegeCost | null; bonus?: SiegeBonus; practice?: boolean };
export type SiegeVerb = "k" | "t" | "b" | "p" | "c" | "u" | "s" | "z";
/** ["k", cell] stone, ["t"|"b"|"p"|"c", cell] tower, ["u", cell] sharpen, ["s", cell] dismiss, ["z", cell] spirit bolt, ["n"] call the next wave. */
export type SiegeOrder = [SiegeVerb, number] | ["n"];
export type SiegeRecord = [number, SiegeVerb, number] | [number, "n"];
export type SiegeRefusal = "" | "over" | "busy" | "cell" | "bolt" | "top" | "funds" | "verb" | "taken" | "trodden" | "closes";
export type SiegeRun = {
  seed: number; practice: boolean; tick: number; hearts: number; shield: number; purse: SiegePurse; bank: SiegePurse; fromBank: SiegePurse;
  stones: Set<number>; towers: Map<number, SiegeTower>; foes: SiegeFoe[]; serial: number; dist: Int16Array;
  wave: number; held: number; resting: boolean; nextAt: number; waveAt: number; queue: [number, SiegeFoeType, number][]; left: number[];
  boltAt: number; points: number; kills: number; leaks: number; over: SiegeCause | null;
  start: { hearts: number; shield: number; purse: SiegePurse; bank: SiegePurse };
};
export type SiegeEvent =
  | { type: "wave"; wave: number }
  | { type: "leak"; foe: SiegeFoeType; hearts: number }
  | { type: "shield"; foe: SiegeFoeType; shield: number }
  | { type: "shot"; cell: number; tower: SiegeTowerType; at: SiegeSpot; blast: number }
  | { type: "kill"; foe: SiegeFoeType; at: SiegeSpot; spoil: SiegePurse }
  | { type: "held"; wave: number; stipend: SiegePurse }
  | { type: "over"; cause: SiegeCause }
  | { type: "bolt"; at: SiegeSpot; cell: number }
  | { type: "stone" | "unstone"; cell: number }
  | { type: "raise" | "sharpen"; cell: number; tower: SiegeTowerType; level: number }
  | { type: "dismiss"; cell: number; tower: SiegeTowerType };
export type SiegeResult = {
  cause: SiegeCause; held: boolean; waves: number; hearts: number; kills: number; leaks: number; ticks: number; score: number;
  fromBank: SiegePurse; practice: boolean; kept: SiegePurse;
};
export const SIEGE: Readonly<{
  cols: number; rows: number; tickMs: number; hearts: number; waves: number; firstTicks: number; waveTicks: number;
  boltTicks: number; boltDamage: number; boltGrowth: number; boltReach: number; slowTicks: number; growth: number; topLevel: number;
  stone: Readonly<SiegeCost>; stoneBack: Readonly<SiegeCost>; healTicks: number; healReach: number;
}>;
export const SIEGE_KINDS: readonly Alchemica[];
export const MAX_TICKS: number;
export const GUILD_PURSE: Readonly<SiegePurse>;
export const RIFT: number;
export const PORTAL: number;
export const BOOST_CAP: number;
export const TOWERS: Readonly<Record<SiegeTowerType, { name: string; letter: SiegeVerb; air: boolean; reveal?: boolean; levels: readonly SiegeTowerLevel[] }>>;
export const FOES: Readonly<Record<SiegeFoeType, { name: string; hp: number; pace: number; armour: number; bite: number; points: number; fly?: boolean; hidden?: boolean; heals?: boolean; splits?: number; into?: SiegeFoeType }>>;
export const WAVES: readonly (readonly [SiegeFoeType, number, number, number])[][];
export function stipendOf(wave: number): SiegePurse;
export function purse(): SiegePurse;
export function centreOf(cell: number): SiegeSpot;
export function distances(blocked: (cell: number) => boolean): Int16Array;
export function neighbours(cell: number): number[];
export function pathOf(run: SiegeRun): number[];
export function createRun(seed: number, setup?: SiegeSetup): SiegeRun;
export function fundsOf(run: SiegeRun): SiegePurse;
export function refundOf(tower: SiegeTower): SiegePurse;
export function costOf(run: SiegeRun, order: SiegeOrder): SiegeCost | null;
export function leavesWay(run: SiegeRun, cell: number): boolean;
export function refusal(run: SiegeRun, order: SiegeOrder): SiegeRefusal;
export function canOrder(run: SiegeRun, order: SiegeOrder): boolean;
export function spoilOf(seed: number, id: number, foe: SiegeFoeType): SiegePurse;
export function boltDamage(run: SiegeRun): number;
export function waveSchedule(wave: number): [number, SiegeFoeType][];
export function leftOf(run: SiegeRun, foe: SiegeFoe): number;
export function boostAt(run: SiegeRun, cell: number): number;
export function order(run: SiegeRun, command: SiegeOrder): SiegeEvent[] | null;
export function step(run: SiegeRun): SiegeEvent[];
export function resultOf(run: SiegeRun): SiegeResult;
export function encodeOrders(orders: readonly SiegeRecord[]): string;
export function parseOrders(text: unknown): SiegeRecord[] | null;
export function replay(seed: number, orders: readonly SiegeRecord[], setup?: SiegeSetup): SiegeResult | null;
