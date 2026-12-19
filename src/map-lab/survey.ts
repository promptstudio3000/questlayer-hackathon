import type { Outline } from "./shell.ts";
// Positions are in decimetres relative to the map origin. Buildings are
// complete shells assigned by their bounding box centre, never clipped.
export type Building = [string, number, number, number[], number[], number[]];
export type District = {
  v: 2;
  key: string;
  buildings: Building[];
  outlines?: Outline[];
  studyRoutes?: number[];
  trees: number[];
  lights: number[];
};
export type TileReader = (
  key: string,
  signal: AbortSignal,
) => Promise<District>;
export async function decodeTile(key: string, bytes: Uint8Array<ArrayBuffer>) {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const d: District = await new Response(stream).json();
  if (
    d.v !== 2 ||
    d.key !== key ||
    !Array.isArray(d.buildings) ||
    !Array.isArray(d.trees) ||
    !Array.isArray(d.lights) ||
    !d.buildings.length ||
    d.buildings.length > 1000
  )
    throw Error("Incorrect survey tile");
  return d;
}
export async function readTile(url: string, key: string, signal: AbortSignal) {
  if (!url) throw Error("Unknown tile");
  const r = await fetch(url, { signal });
  if (!r.ok) throw Error("Missing survey data");
  return decodeTile(key, new Uint8Array(await r.arrayBuffer()));
}
