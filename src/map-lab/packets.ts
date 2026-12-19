import type { Outline } from "./shell.ts";
import type { District, TileReader } from "./survey.ts";
export type Packet = {
  v: 3;
  pack: string;
  cells: Record<string, [Outline[], number[], number[], number[]?]>;
};
import index from "./region/cells.json" with { type: "json" };
const dense = new Set<string>(index.dense);
export function packetFor(key: string) {
  const [x, y] = key.split("_").map(Number);
  const pack = Math.floor(x / 6) + "_" + Math.floor(y / 6);
  return dense.has(pack)
    ? "d" + Math.floor(x / 3) + "_" + Math.floor(y / 3)
    : pack;
}
export async function decodePacket(
  pack: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Packet> {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const p: Packet = await new Response(stream).json();
  if (
    p?.v !== 3 ||
    p.pack !== pack ||
    !p.cells ||
    Object.keys(p.cells).length > 36
  )
    throw Error("Invalid regional packet");
  return p;
}
export function unpackCell(packet: Packet, key: string): District {
  const cell = packet.cells[key];
  if (!cell || packetFor(key) !== packet.pack)
    throw Error("Wrong regional cell");
  const [outlines, trees, lights] = cell;
  if (
    !Array.isArray(outlines) ||
    !outlines.length ||
    outlines.length > 2000 ||
    !Array.isArray(trees) ||
    !Array.isArray(lights) ||
    trees.length % 2 ||
    lights.length % 2
  )
    throw Error("Bad district");
  for (const [id, eave, rise, shape, rings] of outlines) {
    if (
      !Number.isSafeInteger(id) ||
      !(eave > 0 && eave < 2000 && rise >= 0 && rise <= 400) ||
      ![0, 1, 2].includes(shape) ||
      !rings?.length ||
      !rings.every(
        (r) =>
          Array.isArray(r) &&
          r.length >= 6 &&
          r.length <= 8192 &&
          r.length % 2 === 0 &&
          r.every(Number.isSafeInteger),
      )
    )
      throw Error("Bad building footprint");
  }
  return {
    v: 2,
    key,
    buildings: [],
    trees,
    lights,
    outlines,
    studyRoutes: cell[3],
  };
}
// A single move may request four cells in one packet. Coalesce only readers
// with the same cancellation signal, then keep a tiny cache for neighbouring pans.
export function packetReader(
  fetchPacket: (
    pack: string,
    signal: AbortSignal,
  ) => Promise<Uint8Array<ArrayBuffer>>,
): TileReader {
  const cache = new Map<string, Packet>();
  const tasks = new WeakMap<AbortSignal, Map<string, Promise<Packet>>>();
  return async (key, signal) => {
    signal.throwIfAborted();
    const pack = packetFor(key);
    let page = cache.get(pack);
    if (!page) {
      let group = tasks.get(signal);
      if (!group) tasks.set(signal, (group = new Map()));
      let task = group.get(pack);
      if (!task) {
        task = fetchPacket(pack, signal).then((bytes) =>
          decodePacket(pack, bytes),
        );
        group.set(pack, task);
      }
      try {
        page = await task;
      } finally {
        group.delete(pack);
      }
      signal.throwIfAborted();
    }
    const district = unpackCell(page, key);
    cache.delete(pack);
    cache.set(pack, page);
    if (cache.size > 4) cache.delete(cache.keys().next().value!);
    return district;
  };
}
