import type { Alchemica } from "./gotchiverse-finds.mjs";
export type DuelClass = "ninja" | "mage";
export type DuelSpell = "shuriken" | "smoke" | "bolt" | "hex";
export type DuelUlt = "dance" | "nova";
export type DuelBoon = "might" | "haste" | "well" | "hide" | "feet" | "hand" | "wind" | "ward";
export type DuelCause = "won" | "lost";
export type DuelPurse = Record<Alchemica, number>;
export type DuelSetup = { cls: DuelClass; spell: DuelSpell; rival: number };
/** What a gotchi is doing: `wind` a strike is drawn back, `charge` a lunge is gathered, `spin` the Shadow Dance. */
export type DuelState = "idle" | "block" | "wind" | "charge" | "lunge" | "dash" | "cast" | "ult" | "spin" | "recover" | "stun";
export type DuelStats = {
  hp: number; speed: number; apTick: number; dodgeCool: number; dodgeCost: number; strike: number; lunge: number;
  power: number; castLess: number; cool: number; mend: number; blockGain: number; counter: number;
};
export type DuelSkill = {
  block: number; learn: number; counter: number; cut: number; dodge: number; punish: number; think: number; rest: number;
  bold: number; guard: number; lunge: number; feint: number; vary: number; ult: boolean; cast: number;
};
export type DuelFighter = {
  cls: DuelClass; spell: DuelSpell; skill: DuelSkill | null; boons: DuelBoon[]; stats: DuelStats;
  x: number; z: number; hp: number; ap: number; state: DuelState; t: number; since: number; until: number; act: number; mask: number;
  dodgeAt: number; spellAt: number; ultUsed: boolean; dx: number; dz: number;
  bleedUntil: number; slowUntil: number; weakUntil: number; dealt: number;
};
export type DuelShot = { id: number; kind: DuelSpell; who: number; x: number; z: number; dx: number; dz: number; left: number; harm: number; fromX?: number; fromZ?: number; toX?: number; toZ?: number };
export type DuelWave = { id: number; who: number; x: number; z: number; r: number; spent: boolean };
export type DuelRound = { winner: number; by: "fall" | "time"; hp: [number, number]; ticks: number };
export type DuelRun = {
  seed: number; rival: number; tick: number; clock: number; round: number; freeze: number; phase: "fight" | "break" | "over";
  wins: [number, number]; rounds: DuelRound[]; fighters: [DuelFighter, DuelFighter]; shots: DuelShot[]; waves: DuelWave[];
  offers: [DuelBoon[], DuelBoon[]] | null; over: DuelCause | null;
};
export type DuelEvent =
  | { type: "fight" | "start"; round: number }
  | { type: "wind" | "charge" | "ripe" | "lunge" | "feint" | "dash" | "miss" | "dodged" | "blocked" | "counter" | "broken" | "cut" | "nova" | "spin"; who: number }
  | { type: "cast" | "loose"; who: number; spell: DuelSpell; id?: number }
  | { type: "ult"; who: number; ult: DuelUlt }
  | { type: "hit"; who: number; by: "strike" | "lunge" | "spell" | "ult" | "bleed" | "burn"; harm: number }
  | { type: "mark"; who: number; mark: "bleed" | "slow" | "weak" }
  | { type: "burst"; spell: DuelSpell; at: [number, number] }
  | { type: "round"; round: number; winner: number; by: "fall" | "time" }
  | { type: "boon"; who: number; boon: DuelBoon }
  | { type: "over"; cause: DuelCause };
/** `rank` is the rank of the rival beaten, 0 when the duel was lost. */
export type DuelResult = { cause: DuelCause; rival: number; rank: number; wins: number; losses: number; ticks: number; score: number; kept: DuelPurse };
/** [tick, "i", keys] a change of the keys; [tick, "u", place] the boon taken between rounds. */
export type DuelEntry = [number, "i" | "u", number];
export type DuelRecord = { setup: DuelSetup; entries: DuelEntry[] };
export type DuelRival = { rank: number; name: string; title: string; cls: DuelClass; spell: DuelSpell; skill: DuelSkill };

export const DUEL: Readonly<{
  tickMs: number; roundTicks: number; toWin: number; freeze: number; floor: number; ringStart: number; ringEnd: number; ringHold: number; ringClosed: number;
  burnEvery: number; apart: number; body: number; hp: number; ap: number; apStart: number; ultAfter: number;
}>;
export const KEY: Readonly<{ strike: number; block: number; dodge: number; spell: number; ult: number }>;
export const MOVE: Readonly<Record<
  "buffer" | "strikeWind" | "strikeRecover" | "strikeRecoil" | "strikeReach" | "strikeHarm" | "strikePush" | "hitStun" | "counterStun" | "guardRest"
  | "chargeReady" | "chargeMax" | "cancelRecover" | "lungeLift" | "lungeTicks" | "lungeStep" | "lungeReach" | "lungeHarm" | "lungePush" | "lungeStun" | "breakStun" | "lungeRecover" | "lungeMiss"
  | "dashTicks" | "dashStep" | "castRecover" | "spellStun" | "cutLock" | "bleedTicks" | "bleedEvery"
  | "spinTicks" | "spinStep" | "spinEvery" | "spinReach" | "spinHarm" | "spinRecover" | "novaStep" | "novaBand" | "novaHarm" | "novaPush" | "novaStun" | "novaRecover", number>>;
export const CLASSES: Readonly<Record<DuelClass, { name: string; gift: string; speed: number; focus: number; dodge: number; power: number; edge: number; spells: readonly [DuelSpell, DuelSpell]; ult: DuelUlt }>>;
export const CLASS_IDS: readonly DuelClass[];
export const SPELLS: Readonly<Record<DuelSpell, { name: string; blurb: string; cast: number; cost: number; cool: number; radius: number; harm: number; speed?: number; life?: number; lob?: number; turn?: number; bleed?: boolean; slow?: number; weak?: number }>>;
export const ULTS: Readonly<Record<DuelUlt, { name: string; blurb: string; cast: number }>>;
export const BOONS: Readonly<Record<DuelBoon, { name: string; blurb: string }>>;
export const BOON_IDS: readonly DuelBoon[];
export const RIVALS: readonly { rank: number; name: string; title: string; cls: DuelClass | null; spell: DuelSpell | null; skill: DuelSkill }[];
export const DUEL_KINDS: readonly Alchemica[];
export const DUEL_PAY: readonly Readonly<DuelPurse>[];
export const ROUND_PAY: Readonly<DuelPurse>;
export function ringAt(clock: number): number;
export function statsOf(cls: DuelClass, boons?: readonly DuelBoon[]): DuelStats;
export function spellOf(me: DuelFighter): { cast: number; cool: number; harm: number; cost: number };
export function spellReady(run: DuelRun, me: DuelFighter): boolean;
export function dodgeReady(run: DuelRun, me: DuelFighter): boolean;
export function ultReady(run: DuelRun, me: DuelFighter): boolean;
export function rivalOf(seed: number, rank: number): DuelRival | null;
export function createRun(seed: number, setup: DuelSetup): DuelRun | null;
export function pick(run: DuelRun, place: number): DuelEvent[] | null;
export function step(run: DuelRun, mine?: number, theirs?: number): DuelEvent[];
export function botKeys(run: DuelRun, who: number, skill?: DuelSkill): number;
export function resultOf(run: DuelRun): DuelResult;
export function encodeDuel(setup: DuelSetup, entries: readonly DuelEntry[]): string;
export function parseDuel(text: unknown): DuelRecord | null;
export function replay(seed: number, record: DuelRecord): DuelResult | null;
