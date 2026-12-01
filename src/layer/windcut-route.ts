import { windcutPath } from "../../server/layer/windcut-reach.mjs";

type Point = { x: number; z: number };
type Stop = Point & { id: string; name: string };

const names = [
  "Tide Gate",
  "Lighthouse fork",
  "Lighthouse fork",
  "Windcut Reach",
  "Saltprint Camp",
  "Windcut Reach",
  "The timber crossing",
  "The timber crossing",
  "The Split Arch",
  "The Split Arch",
];
const trail: Stop[] = windcutPath.map((p, i) => ({
  ...p,
  id:
    i === 4 ? "windcut-survey" : i === 9 ? "windcut-arch" : "windcut-turn-" + i,
  name: names[i],
}));

function closestSegment(pos: Point) {
  let best = Infinity,
    segment = 0;
  for (let i = 0; i < trail.length - 1; i++) {
    const a = trail[i],
      b = trail[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((pos.x - a.x) * dx + (pos.z - a.z) * dz) / (dx * dx + dz * dz),
      ),
    );
    const d = Math.hypot(pos.x - a.x - dx * t, pos.z - a.z - dz * t);
    if (d < best) {
      best = d;
      segment = i;
    }
  }
  return segment;
}
export function windcutWalk(pos: Point, goal: number): Stop[] {
  const i = closestSegment(pos);
  const stops =
    goal > i
      ? trail.slice(i + 1, goal + 1)
      : trail.slice(goal, i + 1).reverse();
  return stops.filter(
    (s, j) =>
      j === stops.length - 1 || Math.hypot(pos.x - s.x, pos.z - s.z) > 0.85,
  );
}
