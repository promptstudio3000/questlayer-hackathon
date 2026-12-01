import { researchMarker, spanSite } from "./northern-fieldwork.mjs";
const clearance = 0.7;
const boxes = new Map();
function furniture(s) {
  if (boxes.has(s.id)) return boxes.get(s.id);
  const result = [];
  function rect(ax, az, bx, bz) {
    result.push([
      s.x + ax - clearance,
      s.z + az - clearance,
      s.x + bx + clearance,
      s.z + bz + clearance,
    ]);
  }
  rect(-1.65, -4.15, 1.65, -1.9); // Working bench
  rect(-8.1, -10.3, -1.45, -7.5); // Exhibit behind the desk
  if (s.task === "span") {
    const { dx, dz, length } = spanSite(s);
    rect(dx - length / 2 - 0.9, dz - 1.2, dx + length / 2 + 0.9, dz + 1.2);
  }
  if (s.task === "sample" || s.task === "sequence")
    for (let i = -1; i <= 1; i++) rect(i * 6 - 0.81, 5.19, i * 6 + 0.81, 6.81);
  boxes.set(s.id, result);
  return result;
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function inside(p, r) {
  return (
    p.x > r[0] + 0.005 &&
    p.x < r[2] - 0.005 &&
    p.z > r[1] + 0.005 &&
    p.z < r[3] - 0.005
  );
}
function crosses(a, b, r) {
  // A tangent along a visible corner is walkable; the rectangle is already
  // enlarged past the real player capsule.
  let lo = 0,
    hi = 1;
  for (const [u, v, min, max] of [
    [a.x, b.x, r[0] + 0.025, r[2] - 0.025],
    [a.z, b.z, r[1] + 0.025, r[3] - 0.025],
  ]) {
    const delta = v - u;
    if (!delta) {
      if (u <= min || u >= max) return false;
      continue;
    }
    const s = (min - u) / delta,
      t = (max - u) / delta;
    lo = Math.max(lo, Math.min(s, t));
    hi = Math.min(hi, Math.max(s, t));
    if (lo >= hi) return false;
  }
  return true;
}
export function researchFootpath(pos, stops, station) {
  if (!station || distance(pos, station) > 23 || !stops.length) return stops;
  const target = stops[0],
    d = distance(pos, target);
  if (d < 3.75) return stops;
  const obstacles = furniture(station);
  let goal = target;
  // Reach the instrument's working face; its central post is a solid model.
  if ((researchMarker(target.id) ?? -1) >= 0)
    goal = {
      ...target,
      x: target.x + ((pos.x - target.x) / d) * 2.25,
      z: target.z + ((pos.z - target.z) / d) * 2.25,
    };
  const clear = (a, b) =>
    !obstacles.some((r) => !inside(a, r) && crosses(a, b, r));
  if (clear(pos, goal)) return stops;
  const nodes = [pos, goal];
  for (const [x, z, xx, zz] of obstacles)
    for (const [px, pz] of [
      [x, z],
      [xx, z],
      [xx, zz],
      [x, zz],
    ]) {
      const p = { x: px, z: pz };
      if (!obstacles.some((r) => inside(p, r))) nodes.push(p);
    }
  const best = new Array(nodes.length).fill(Infinity),
    previous = new Array(nodes.length).fill(-1),
    done = new Set();
  best[0] = 0;
  while (done.size < nodes.length) {
    let u = -1;
    for (let i = 0; i < nodes.length; i++)
      if (
        !done.has(i) &&
        Number.isFinite(best[i]) &&
        (u < 0 || best[i] < best[u])
      )
        u = i;
    if (u < 0 || u === 1) break;
    done.add(u);
    for (let v = 1; v < nodes.length; v++) {
      const cost = best[u] + distance(nodes[u], nodes[v]);
      if (cost < best[v] && clear(nodes[u], nodes[v])) {
        best[v] = cost;
        previous[v] = u;
      }
    }
  }
  if (previous[1] < 0) return stops;
  const via = [];
  for (let v = previous[1]; v > 0; v = previous[v])
    if (distance(pos, nodes[v]) > 0.16)
      via.unshift({ id: "north-path-" + v, name: "Survey road", ...nodes[v] });
  return [...via, ...stops];
}
