export function plotFrontage(lot: {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  use: string;
}): { owner: string; side: string; middle: number; x: number; z: number };
