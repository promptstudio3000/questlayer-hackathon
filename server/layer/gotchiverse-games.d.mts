import type { Alchemica } from "./gotchiverse-finds.mjs";
import type { HopResult } from "./hop-game.mjs";
import type { WatchResult } from "./watch-game.mjs";
import type { DuelResult } from "./duel-game.mjs";
import type { HuntFace, HuntResult } from "./hunt-game.mjs";
import type { RunResult } from "./run-game.mjs";
import type { SiegeResult } from "./siege-game.mjs";
export type GameId = "hop" | "watch" | "duel" | "hunt" | "run" | "siege";
/** `far` is how far the player ever came: rows of Alchemica Hop, waves held of Portal Watch, the highest rank beaten in the Aarena, most crystals of one hunt, paces of the rift road, waves weathered at the practice gate. */
export type GameCard = { id: GameId; name: string; blurb: string; best: number; far: number; plays: number };
/**
 * An open round. Crystal Hunt hides its quarry: its `seed` is 0 while it is played and `face` shows what
 * has been uncovered (`seeker` names the dweller whose keepsake the quarry may hold).
 */
export type GameRound = { id: string; game: GameId; seed: number; endsAt: number; face?: HuntFace & { seeker: string | null } };
/** What every settled round carries: the Alchemica booked for it and the shards the full satchel could not take. */
type Settled = { round: string; gained: Record<Alchemica, number>; unpaid: number; record: boolean };
export type HopGameResult = HopResult & Settled & { game: "hop" };
export type WatchGameResult = WatchResult & Settled & { game: "watch" };
export type DuelGameResult = DuelResult & Settled & { game: "duel" };
/** `errand` holds the words of a dweller's errand that the lost thing of the quarry finished. */
export type HuntGameResult = HuntResult & Settled & { game: "hunt"; errand?: string };
export type RunGameResult = RunResult & Settled & { game: "run" };
/** A practice gate of Gate Siege: it pays nothing. */
export type SiegeGameResult = SiegeResult & Settled & { game: "siege" };
export type GameResult = HopGameResult | WatchGameResult | DuelGameResult | HuntGameResult | RunGameResult | SiegeGameResult;
/**
 * `freed`: the gotchis this player set free from the Warden's cage, oldest first (at most `FREED_KEPT`).
 * `safe`: false out where Lickquidators hunt this player; no game begins there (`UNSAFE` says why).
 */
export type GamesView = { list: GameCard[]; round: GameRound | null; last: GameResult | null; satchel: { cap: number; used: number; left: number }; freed: { name: string; day: string }[]; safe: boolean };
export const UNSAFE: string;
export const FREED_KEPT: number;
export const ROUND_LIFE_MS: number;
export const CLOCK_SLACK_MS: number;
export const SHARD_AMOUNT: Readonly<Record<Alchemica, number>>;
export const GAMES: readonly { id: GameId; name: string; blurb: string }[];
type Ctx = { now: number; day: string; tide: number; tier: number; room: () => boolean };
type Spot = { x: number; y: number; z: number } | null | undefined;
export function gamesView(w: Record<string, any>, p: Record<string, any>, h: { seed: number; south?: boolean }, r: Spot, ctx: Ctx): GamesView;
export function gameAction(w: Record<string, any>, p: Record<string, any>, h: { seed: number; south?: boolean }, r: Spot, cmd: string, a: Record<string, unknown>, ctx: Ctx): string;
