import type { RegionalSite } from "./regional-sites.mjs";
import type { BLOCK, Column } from "./world.mjs";
export const windcutSites: ReadonlyArray<RegionalSite>;
export const windcutPath: ReadonlyArray<{ x: number; z: number }>;
export function inWindcut(x: number, z: number): boolean;
export function windcutSurface(
  x: number,
  z: number,
  original: Column,
  blocks: typeof BLOCK,
): Column;
