import type { Alchemica } from "./gotchiverse-finds.mjs";
export type HopMove = "f" | "l" | "r";
export type HopCause = "hearts" | "tide" | "dawn";
export type HopPurse = Record<Alchemica, number>;
export type HopLick = { period: number; phase: number };
export type HopRow = { n: number; kind: "start" | "gate" | "calm" | "thorn" | "prowl"; thorns: number; shards: (Alchemica | null)[]; licks: HopLick[] };
export type HopCourse = { seed: number; laneAt: (n: number) => number; row: (n: number) => HopRow };
export type HopRun = {
  course: HopCourse; tick: number; row: number; col: number; hearts: number; grace: number; tide: number; lastMove: number;
  carried: HopPurse; safe: HopPurse; taken: Set<number>; points: number; gates: number; over: HopCause | null;
};
export type HopEvent =
  | { type: "shard"; kind: Alchemica; row: number; col: number }
  | { type: "gate"; gate: number; saved: number }
  | { type: "hit"; hearts: number }
  | { type: "over"; cause: HopCause };
export type HopResult = { cause: HopCause; rows: number; gates: number; hearts: number; ticks: number; score: number; kept: HopPurse; lost: HopPurse };
export const HOP: Readonly<{
  cols: number; tickMs: number; maxTicks: number; moveTicks: number; hearts: number; graceTicks: number; gateEvery: number; startCol: number;
  tideStart: number; tideBase: number; tideRamp: number; hardRow: number;
}>;
export const HOP_KINDS: readonly Alchemica[];
export const HOP_AMOUNT: Readonly<HopPurse>;
export const HOP_POINTS: Readonly<HopPurse>;
export const HOP_MOVES: readonly HopMove[];
export function createCourse(seed: number): HopCourse;
export function lickCol(lick: HopLick, tick: number): number;
export function lickGlide(lick: HopLick, tick: number): number;
export function harmAt(course: HopCourse, n: number, col: number, tick: number): boolean;
export function createRun(seed: number): HopRun;
export function canHop(run: HopRun, move: HopMove): boolean;
export function step(run: HopRun, move?: HopMove | null): HopEvent[];
export function resultOf(run: HopRun): HopResult;
export function encodeMoves(moves: readonly (readonly [number, HopMove])[]): string;
export function parseMoves(text: unknown): [number, HopMove][] | null;
export function replay(seed: number, moves: readonly (readonly [number, HopMove])[]): HopResult | null;
