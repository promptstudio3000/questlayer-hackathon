import type { Alchemica } from "./gotchiverse-finds.mjs";
export type HuntPurse = Record<Alchemica, number>;
export type HuntCause = "clear" | "dry" | "out";
/** ["d", cell] digs, ["c", cell] rings a chime over the nine cells around it, ["x"] climbs out. */
export type HuntAction = ["d" | "c", number] | ["x"];
export type HuntVein = { kind: Alchemica; length: number };
export type HuntQuarry = { seed: number; rock: Uint8Array; vein: Int8Array; relic: number; relicName: string; crystals: number };
export type Hunt = {
  quarry: HuntQuarry; oil: number; chimes: number; dug: Uint8Array; heard: Uint8Array; veinDug: number[];
  found: HuntPurse; bonus: HuntPurse; crystals: number; veins: number; relic: boolean; points: number; actions: number; over: HuntCause | null;
};
export type HuntEvent =
  | { type: "chime"; cell: number; sings: number[] }
  | { type: "crystal"; cell: number; kind: Alchemica; vein: number; whole: boolean }
  | { type: "earth"; cell: number; glow: number; glint: boolean }
  | { type: "relic"; cell: number; glow: number; glint: boolean; name: string }
  | { type: "over"; cause: HuntCause };
/** One cell as the digger sees it: a boulder, a dug cell with what it held, an unturned cell a chime heard (or not) singing, or plain unturned ground. */
export type HuntCell = {
  rock?: true; dug?: "earth" | "relic" | "crystal"; glow?: number; glint?: boolean; kind?: Alchemica; vein?: number; sings?: boolean;
};
export type HuntFace = {
  cells: HuntCell[]; oil: number; chimes: number; crystals: number; left: number; actions: number;
  whole: boolean[]; kept: HuntPurse; relic: string | null; score: number;
};
export type HuntResult = { cause: HuntCause; crystals: number; veins: number; relic: string | null; oil: number; ticks: number; score: number; kept: HuntPurse; seed: number };
export const HUNT: Readonly<{ size: number; oil: number; chimes: number; rocks: number; maxActions: number }>;
export const HUNT_KINDS: readonly Alchemica[];
export const VEINS: readonly Readonly<HuntVein>[];
export const HUNT_POINTS: Readonly<Record<Alchemica | "vein" | "relic" | "clear" | "oil", number>>;
export const RELICS: readonly string[];
export function around(cell: number, corners?: boolean): number[];
export function createQuarry(seed: number): HuntQuarry;
export function glowAt(quarry: HuntQuarry, cell: number): number;
export function glintAt(quarry: HuntQuarry, cell: number): boolean;
export function createHunt(seed: number): Hunt;
export function canAct(hunt: Hunt, action: HuntAction): boolean;
export function act(hunt: Hunt, action: HuntAction): HuntEvent[] | null;
export function keptOf(hunt: Hunt): HuntPurse;
export function resultOf(hunt: Hunt): HuntResult;
export function faceOf(hunt: Hunt): HuntFace;
export function encodeHunt(actions: readonly HuntAction[]): string;
export function parseHunt(text: unknown): HuntAction[] | null;
export function replayHunt(seed: number, actions: readonly HuntAction[]): Hunt | null;
export function replay(seed: number, actions: readonly HuntAction[]): HuntResult | null;
