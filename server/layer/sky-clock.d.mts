export const DAY_SECONDS: number;
export function dayPhase(nowMs?: number): number;
export type SkyHalf = "night" | "day";
export function halfOf(south: boolean): SkyHalf;
export function sunElevation(phase: number): number;
