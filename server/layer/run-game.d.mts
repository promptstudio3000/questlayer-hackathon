import type { Alchemica } from "./gotchiverse-finds.mjs";
export type RunPurse = Record<Alchemica, number>;
export type RunCause = "freed" | "thrown" | "caught";
export type RunAct = "j" | "s" | "d";
export type RunAttack = "sweep" | "swing" | "stomp" | "spit";
export type RunItem = { id: number; type: "thorn" | "bar" | "pit" | "lick" | "shard"; x0: number; x1: number; kind?: Alchemica; y?: number };
export type RunTrack = { seed: number; items: RunItem[]; gates: number[]; end: number; caged: string };
export type RunLick = RunItem & { wake: number | null };
export type RunWarden = { n: number; state: "rest" | "tell" | "strike" | "daze" | "reel"; timer: number; attack: { type: RunAttack; tell: number } | null; since: number };
export type Run = {
  track: RunTrack; tick: number; x: number; y: number; vy: number; slide: number; dash: number; rest: number; stumble: number; grace: number;
  lead: number; stretch: number; gates: number; carried: RunPurse; points: number; banished: number; taken: Set<number>; gone: Set<number>;
  licks: RunLick[]; next: number; phase: "road" | "warden"; hearts: number; warden: RunWarden | null; strikes: number; over: RunCause | null;
};
export type RunEvent =
  | { type: "jump" | "slide" | "dash" | "land" | "warden" | "daze" | "caught" | "thrown" }
  | { type: "strike"; strikes: number }
  | { type: "freed"; name: string }
  | { type: "hit"; what: string; x: number }
  | { type: "banish"; x: number; kind: Alchemica | null }
  | { type: "shard"; kind: Alchemica; id: number }
  | { type: "gate"; gate: number }
  | { type: "tell" | "attack"; attack: RunAttack }
  | { type: "over"; cause: RunCause };
export type RunResult = {
  cause: RunCause; paces: number; gates: number; strikes: number; banished: number; hearts: number; freed: string | null; ticks: number; score: number; kept: RunPurse;
};
export const RUN: Readonly<{
  tickMs: number; stretches: number; stretchPaces: number; pace: readonly number[]; jump: number; gravity: number; bounce: number; stand: number; crouch: number; half: number;
  slideTicks: number; dashTicks: number; dashRest: number; stumbleTicks: number; stumblePace: number; graceTicks: number;
  leadStart: number; leadMax: number; leadRegen: number; pitFall: number; gatePush: number; walk: number; wakeReach: number;
  hearts: number; strikes: number; volley: number; dazeTicks: number; wardenTicks: number; maxTicks: number;
}>;
export const RUN_KINDS: readonly Alchemica[];
export const RUN_POINTS: Readonly<Record<Alchemica | "lick" | "strike" | "freed" | "heart", number>>;
export const WARDEN_PAY: Readonly<RunPurse>;
export const ATTACKS: readonly RunAttack[];
export const ACTIVE: Readonly<Record<RunAttack, number>>;
export const CAGED: readonly string[];
export function createTrack(seed: number): RunTrack;
export function lickAt(lick: RunItem & { wake?: number | null }, tick: number): number;
export function attackOf(seed: number, n: number, strikes: number): { type: RunAttack; tell: number };
export function createRun(seed: number): Run;
export function canAct(run: Run, act: RunAct): boolean;
export function step(run: Run, act?: RunAct | null): RunEvent[];
export function pacesOf(run: Run): number;
export function resultOf(run: Run): RunResult;
export function encodeRun(presses: readonly [number, RunAct][]): string;
export function parseRun(text: unknown): [number, RunAct][] | null;
export function replay(seed: number, presses: readonly [number, RunAct][]): RunResult | null;
