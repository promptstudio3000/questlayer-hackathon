import regionCells from "./region/cells.json" with { type: "json" };
import cellList from "./city/cells.json" with { type: "json" };
// Local east / south in metres. The grid retains the original pilot's indices.
export const CENTER: [number, number] = [13.377612, 49.747447];
import { MIN_ZOOM } from "./gate.ts";
export { MIN_ZOOM, requested } from "./gate.ts";
export type XY = [number, number];
export type Look = "classic" | "town" | "arcade";
const cityCells = new Set(cellList);
// Row-major bit mask. Never build hundreds of thousands of string keys.
// atob returns one code unit per byte, so this is a single direct lookup.
const { x: left, y: top, w: width, h: height, bits, revision } = regionCells;
export const mapRevision = revision;
const bitmap = atob(bits);
function occupied(x: number, y: number) {
  const u = x - left,
    v = y - top;
  if (u >= 0 && u < width && v >= 0 && v < height) {
    const n = v * width + u;
    if (bitmap.charCodeAt(n >> 3) & (1 << (n & 7))) return true;
  }
  return cityCells.has(x + "_" + y);
}
// The model matrix uses one Mercator unit scale at the city origin.
// Project every point into that same plane, including remote districts.
const rad = Math.PI / 180;
const radius = 6371008.8 * Math.cos(CENTER[1] * rad);
const latitudeY = (lat: number) => Math.asinh(Math.tan(lat * rad));
const originY = latitudeY(CENTER[1]);
export const local = ([lng, lat]: XY): XY => [
  (lng - CENTER[0]) * rad * radius,
  (originY - latitudeY(lat)) * radius,
];
export const geographic = ([x, z]: XY): XY => [
  CENTER[0] + x / radius / rad,
  Math.atan(Math.sinh(originY - z / radius)) / rad,
];
const index = (x: number) => Math.floor((x + 1000) / 400);
export const cellAt = ([x, z]: XY) => index(x) + "_" + index(z);
export function inside(center: XY, zoom: number) {
  if (zoom < MIN_ZOOM) return false;
  const [x, y] = local(center);
  return occupied(index(x), index(y));
}
export function tileBounds(key: string) {
  const [col, row] = key.split("_").map(Number);
  return [col * 400 - 1000, row * 400 - 1000, col * 400 - 600, row * 400 - 600];
}
// 3D blocks load this far around the middle of the map (Lubos 19 Dec 2026:
// "only a few blocks" at 155 m; 600 m is up to 4 x 4 cells of 400 m).
export const TILE_REACH_M = 600;
// Sparse west and north edges have no empty stand-in cells. Visit only
// the cells within reach, independent of the total archive size.
export function tileKeys([x, z]: XY, reach = TILE_REACH_M) {
  const keys: string[] = [];
  if (!occupied(index(x), index(z))) return keys;
  for (let i = index(x - reach); i <= index(x + reach); i++)
    for (let j = index(z - reach); j <= index(z + reach); j++) {
      const k = i + "_" + j;
      if (occupied(i, j)) keys.push(k);
    }
  return keys;
}
export function footprintMask(keys: string[]) {
  const bounds = keys.map(tileBounds);
  const [l, t, r, b] = [0, 1, 2, 3].map(
    (i) =>
      (i < 2 ? Math.min : Math.max)(...bounds.map((q) => q[i])) +
      (i < 2 ? 5 : -5),
  );
  const ring: XY[] = [
    [l, t],
    [l, b],
    [r, b],
    [r, t],
    [l, t],
  ];
  return { type: "Polygon" as const, coordinates: [ring.map(geographic)] };
}
export function maskGroups(keys: string[]) {
  const coords = keys.map((k) => k.split("_").map(Number));
  if (
    new Set(coords.map((a) => a[0])).size *
      new Set(coords.map((a) => a[1])).size ===
    keys.length
  )
    return [keys];
  // Do not suppress regular buildings in the missing corner of an L.
  return keys.map((k) => [k]);
}
