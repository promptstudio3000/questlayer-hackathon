// Quests load as the map moves (owner, 14 Dec 2026): instead of tapping area
// cells one by one, a settled map view searches the spots it shows, nearest to
// the middle first. The server adds the quest places of each spot's H3 cell
// (res 7, about 1.2 km across), so spots sit about that far apart.
import type { Point } from "./types";

/** From this zoom the map searches what it shows; further out the area cells stay tappable. */
export const AUTO_SEARCH_ZOOM = 12.5;
/** Spots of one view at most: the rest wait for the next view. */
export const AUTO_SEARCH_MAX = 4;
/** A spot closer than this to an already searched one is the same area. */
export const AUTO_SEARCH_SPACING_M = 900;
const STEP_M = 1200;
const REACH_M = 2600;

function offset(from: Point, northM: number, eastM: number): Point {
  return {
    lat: from.lat + (northM / 6371000) * (180 / Math.PI),
    lng: from.lng + (eastM / (6371000 * Math.cos((from.lat * Math.PI) / 180))) * (180 / Math.PI),
  };
}

/**
 * Spots to search for a map view: a grid around the middle, inside the
 * visible box [west, south, east, north] and within 2.6 km of the middle
 * (a tilted map shows far into the distance), nearest first.
 */
export function autoSearchSpots(center: Point, bounds: readonly [number, number, number, number]): Point[] {
  const [west, south, east, north] = bounds;
  const spots: { p: Point; d: number }[] = [];
  const n = Math.ceil(REACH_M / STEP_M);
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const d = Math.hypot(i, j) * STEP_M;
      if (d > REACH_M) continue;
      const p = offset(center, i * STEP_M, j * STEP_M);
      if (p.lng < west || p.lng > east || p.lat < south || p.lat > north) continue;
      spots.push({ p, d });
    }
  return spots.sort((a, b) => a.d - b.d).map((s) => s.p);
}
