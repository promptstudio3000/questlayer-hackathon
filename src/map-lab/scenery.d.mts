import type { Map as LibreMap } from "maplibre-gl";
import type { District } from "./survey.ts";
import type { XY } from "./footprints.ts";
import type { SkyPhase } from "../sun.ts";
export interface Frame {
  focus: XY;
  records: unknown[];
  grid?: unknown;
}
export interface Scenery {
  onRefresh(fn: () => void): void;
  revision: string;
  snapshot(focus: XY): Frame;
  hasProps(): boolean;
  dispose(): void;
}
export function mountScenery(
  map: LibreMap,
  root: HTMLElement,
  base: string,
): Scenery;
export function joinModels(
  tiles: District[],
  frame?: Frame,
): { tiles: District[]; models: unknown[] };
type Vertex = [number, number, number];
export function liftBuilding(
  pos: number[],
  offset: number,
  grid: unknown,
  x: number,
  z: number,
): void;
export function drawScenery(
  face: (a: Vertex, b: Vertex, c: Vertex, color: number, shade: number) => void,
  pos: number[],
  snapshot: Frame | undefined,
  models: unknown[],
  detail: boolean,
  phase: SkyPhase,
  afterBuildings: number,
): void;
