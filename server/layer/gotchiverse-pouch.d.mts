import type { Alchemica } from "./gotchiverse-finds.mjs";
import type { Lick } from "./gotchiverse-wild.mjs";

export type Amounts = Record<Alchemica, number>;
export const TITHE: number;
export const BANK: Readonly<{ id: string; name: string; x: number; y: number; z: number; reach: number }>;
export const WAKES: ReadonlyArray<Readonly<{ name: string; x: number; y: number; z: number }>>;
export const HUNT: Readonly<{
  hearts: number; notice: number; keep: number; reach: number; speed: Readonly<{ soldier: number; speedy: number }>;
  tellMs: number; gapMs: number; firstMs: number; giveUpMs: number; restMs: number; bonkRestMs: number; regenMs: number; stepMs: number;
  jump: number; gapLimitMs: number;
}>;
/** The pouch, the bank and the Portal's war chest, as the satchel panel shows them. */
export type PouchView = {
  carried: Amounts; banked: Amounts; tithe: number; toll: Amounts; chest: Amounts;
  bank: { name: string; x: number; z: number; reach: number }; atBank: boolean;
};
export type Hunter = { id: string; x: number; z: number; /** Milliseconds left of the tell; null while it closes in. */ tell: number | null };
export type Spill = { lick: string; loot: Amounts; x: number; z: number; name: string };
export type HuntView = { hearts: number; max: number; risk: boolean; hunters: Hunter[]; spill: Spill | null };
export type Fall = { at: number; lick: string | null; loot: Amounts; wake: { x: number; y: number; z: number; name: string } };
/** The presence reply's hunt: the view, the licks of this sample, a fall if one happened, and the wallet after it. */
export type HuntReply = HuntView & { licks: number; fell: Fall | null; wake: Fall["wake"] | null; alchemica: Amounts; banked: Amounts };
type Player = Record<string, any>;
type Here = { seed?: number; south?: boolean };
type Spot = { x: number; y: number; z: number } | null | undefined;
type HuntCtx = { seed: number; tide: number; tier: number; marks?: Record<string, { hits: number; gone: boolean }> };

export function settlePouch(p: Player): Player;
export function carriedOf(p: Player): Amounts;
export function bankedOf(p: Player): Amounts;
export function titheOf(carried: Partial<Amounts>): Amounts;
export function atBank(h: Here, r: Spot): boolean;
export function pouchView(w: Record<string, any>, p: Player, h: Here, r: Spot): PouchView;
export function pouchAction(w: Record<string, any>, p: Player, h: Here, r: Spot, cmd: string, a?: unknown): string;
export function huntingGround(seed: number, x: number, z: number): number;
export function atRisk(seed: number, x: number, z: number, tier: number): boolean;
export function huntStep(p: Player, sample: { x: number; z: number; at: number }, ctx: HuntCtx): { licks: number; fell: Fall | null };
export function huntSpot(p: Player, lick: Lick, nowMs: number, hits?: number): { x: number; z: number; heading: number };
export function huntBonked(p: Player, id: string, nowMs: number): void;
export function reclaim(p: Player, id: string, tide: number): string | null;
export function huntView(p: Player, ctx: HuntCtx, nowMs: number): HuntView;
