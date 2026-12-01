import type { Study } from "./northern-fieldwork.mjs";
type Stop = { id: string; name: string; x: number; z: number };
export const researchGate: Stop;
export function researchRoute(
  pos: { x: number; z: number },
  target: Stop,
): Stop[] | null;
export function researchNeighbours(id: string): Study[];
