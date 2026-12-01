import type { Alchemica } from "./gotchiverse-finds.mjs";
export type DwellerRole = "forager" | "prospector" | "fisher" | "stargazer" | "courier" | "shepherd" | "cartographer";
export type Dweller = {
  id: string; name: string; role: DwellerRole; x: number; z: number; ground: number; zone: string; zoneName: string; tier: number;
  outfit: string; phase: number; greeting: string;
};
export type Lick = {
  id: string; kind: "soldier" | "speedy"; x: number; z: number; ground: number; rx: number; rz: number; period: number; phase: number;
  zone: string; tier: number; hits: number; spoils: { kind: Alchemica; amount: number };
};
export type Reward = Partial<Record<Alchemica, number>>;
export type ErrandType = "letter" | "shoo" | "gather" | "relic";
export type ErrandOffer = { type: ErrandType; need: number; to: { id: string; name: string; x: number; z: number } | null; ask: string; reward: { kind: Alchemica; amount: number } };
export type Errand = { day: string; from: string; name: string; type: ErrandType; need: number; have: number; to: ErrandOffer["to"]; reward: ErrandOffer["reward"] };
export type SurveyMark = { n: number; x: number; z: number; ground: number; name: string; done?: boolean };
export type Survey = { day: string; from: string; name: string; marks: (SurveyMark & { done: boolean })[]; reward: Record<Alchemica, number> };
export type LickMark = { hits: number; at: number; gone: boolean };
export type WildView = {
  day: string; tide: number;
  here: (Dweller & {
    roleName: string; greeted: boolean; delivery: boolean;
    errand: (ErrandOffer & { state: "open" | "active" | "busy" | "done" | "rested" }) | null;
    survey: { fee: number; state: "open" | "active" | "busy" | "rested" | "sealed"; reward: Record<Alchemica, number> | null } | null;
  }) | null;
  gifts: { left: number }; errands: { left: number; active: Errand | null; done: string[] };
  epic: Survey | null; epicFee: number; surveys: { left: number }; licks: Record<string, LickMark>;
  /** Gotchis set free from the Warden's cage in Portal Run, who wait in the Guild yard (oldest first). */
  guests: string[];
};
export type BonkReply = { id: string; hits: number; need: number; gone: boolean; gained: Reward | null; message: string; alchemica: Record<Alchemica, number> };
export const DWELLER_CELL: number;
export const GUESTS: number;
export const LICK_CELL: number;
export const TALK_TOUCH: number;
export const TALK_REACH: number;
export const BONK_TOUCH: number;
export const BONK_REACH: number;
export const LICK_LEAP: number;
export const DAILY_GIFTS: number;
export const DAILY_ERRANDS: number;
export const EPIC_FEE: number;
export const MARK_REACH: number;
/** Lantern Court and the Great Portal are warded: [x, z, radius] on the Night half. */
export const WARDS: ReadonlyArray<readonly [number, number, number]>;
export const ROLE_NAMES: Readonly<Record<DwellerRole, string>>;
export function dwellersInCell(seed: number, cx: number, cz: number): Dweller[];
export function dwellersNear(seed: number, x: number, z: number, radius: number): Dweller[];
export function dwellerById(seed: number, id: string): Dweller | null;
export function dwellerSpot(dweller: Dweller, seconds: number): { x: number; z: number; heading: number };
export function licksInCell(seed: number, tide: number, cx: number, cz: number): Lick[];
export function licksNear(seed: number, tide: number, x: number, z: number, radius: number): Lick[];
export function lickById(seed: number, id: string): Lick | null;
export function lickSpot(lick: Lick, seconds: number, leaps?: number): { x: number; z: number; heading: number };
export function errandOf(seed: number, dweller: Dweller, day: string): ErrandOffer | null;
export function surveyOf(seed: number, dweller: Dweller, day: string, tier?: number): { marks: SurveyMark[]; reward: Record<Alchemica, number> } | null;
export function errandProgress(p: Record<string, any>, what: "gather" | "shoo" | "relic"): { reward: Reward; message: string } | null;
type Ctx = {
  now: number; day: string; tide: number; tier: number; room: () => boolean;
  /** Where a hunting Lickquidator stands for this explorer (gotchiverse-pouch.mjs); its beat otherwise. */
  spot?: (lick: Lick, hits: number) => { x: number; z: number; heading: number };
  bonked?: (lick: Lick) => void;
  /** What a banished Lickquidator had swallowed comes back; the line to add to the message, or null. */
  banished?: (lick: Lick) => string | null;
};
type Spot = { x: number; y: number; z: number } | null | undefined;
export function wildView(w: Record<string, any>, p: Record<string, any>, h: { seed: number; south?: boolean }, r: Spot, ctx: Ctx): WildView;
export function bonk(p: Record<string, any>, h: { seed: number; south?: boolean }, r: Spot, id: string, ctx: Ctx): BonkReply;
export function wildAction(w: Record<string, any>, p: Record<string, any>, h: { seed: number; south?: boolean }, r: Spot, cmd: string, a: Record<string, unknown>, ctx: Ctx): string;
