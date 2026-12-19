import { BufferAttribute, BufferGeometry } from "three";
import { cityGeometry } from "./model.ts";
import { bakePavement, type Pavement } from "./pavement.ts";
import type { SkyPhase } from "../sun.ts";
import type { District } from "./survey.ts";
import type { Look, XY } from "./footprints.ts";
export type Request = {
  blocks: District[];
  look: Look;
  phase: SkyPhase;
  detail: boolean;
  focus: XY;
  scenery?: import("./scenery.mjs").Frame;
  ornaments: boolean;
  streets: boolean;
};
export type Batch = {
  anchor: XY;
  geometry: BufferGeometry;
  grounds: Pavement[];
};
export type BatchPayload = {
  anchor: XY;
  position: Float32Array;
  color: Float32Array;
  uv: Float32Array;
  grounds: Pavement[];
};
export type Assembler = {
  run: (job: Request, signal: AbortSignal) => Promise<Batch>;
  dispose: () => void;
};
export function buildScene(job: Request): Batch {
  const { blocks, look, phase, detail, focus, ornaments, streets } = job;
  // The municipal pavement texture is baked in the original survey plane.
  const anchor: XY = blocks.every((d) => d.outlines) ? focus : [0, 0];
  const geometry = cityGeometry(
    blocks,
    look,
    phase,
    detail,
    focus,
    ornaments,
    streets,
    anchor,
    job.scenery,
  );
  const grounds: Pavement[] = [];
  for (const d of geometry.userData.streets)
    grounds.push(bakePavement(d, geometry, phase));
  return { geometry, grounds, anchor };
}
export function unpack({
  position,
  color,
  uv,
  grounds,
  anchor,
}: BatchPayload): Batch {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  return { geometry, grounds, anchor };
}
