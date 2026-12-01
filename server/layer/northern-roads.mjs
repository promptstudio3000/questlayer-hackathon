import {forestWalk,forestFork,forestGoal,forestTrailhead} from "./daark-trail.mjs";
import { researchFootpath } from "./northern-footpaths.mjs";
import { habitatSurface } from "./northern-habitats.mjs";
import { atlasRegions } from "./gotchiverse-world.mjs";
import {
  spanSite,
  researchMission,
  researchStations,
} from "./northern-fieldwork.mjs";
const lookup = new Map(atlasRegions.map((r) => [r.id, r]));
const hubs = new Map(researchStations.map((s) => [s.regionId, s]));
for (const id of ["great-portal", "the-aarena", "poly-lakes", "broken-line"]) {
  const r = lookup.get(id);
  hubs.set(id, { id: "way-" + id, name: r.name, x: r.x + (id === "great-portal" ? 40.5 : 32.5), z: r.z + 4.5 });
}
hubs.set("city-gate", {
  id: "northern-gate",
  name: "North road",
  x: 12.5,
  z: -103.5,
});
for(const place of forestWalk)hubs.set(place.id,place);
const forestBends = new Set(forestWalk.slice(2).map(p=>p.id));
const routes = [
  [
    "city-gate",
    "great-portal",
    forestFork.id,
    "the-aarena",
    "yield-fields",
    "alpha-river-valley",
    "north-beach",
    "rofl-reefs",
    "broken-line",
    "defi-desert",
    "genesis-blocks",
    "alpha-river-valley",
  ],
  [...forestWalk.map(p=>p.id),"daark-forest"],
  ["the-aarena", "daark-forest", "caaverns", "defi-desert"],
  ["alpha-river-valley", "laughing-peaks", "shelnot-pass", "the-beyond"],
  [
    "yield-fields",
    "poly-lakes",
    "phaantastic-grounds",
    "open-steppe",
    "the-ranging-range",
  ],
  [
    "poly-lakes",
    "aalpha-lake",
    "liquidator-ruins",
    "maagma-springs",
    "mount-oomf",
    "the-infinity-cliffs",
    "impassable-sea",
  ],
];
const edges = [],
  neighbours = new Map(),
  grid = new Map(),
  pads = new Map();
const cell = (x, z) => Math.floor(x / 64) + ":" + Math.floor(z / 64);
function index(indexMap, a, b, r, value) {
  for (
    let x = Math.floor((Math.min(a.x, b.x) - r) / 64);
    x <= Math.floor((Math.max(a.x, b.x) + r) / 64);
    x++
  )
    for (
      let z = Math.floor((Math.min(a.z, b.z) - r) / 64);
      z <= Math.floor((Math.max(a.z, b.z) + r) / 64);
      z++
    ) {
      const k = x + ":" + z;
      if (!indexMap.has(k)) indexMap.set(k, []);
      indexMap.get(k).push(value);
    }
}
for (const path of routes)
  for (let i = 1; i < path.length; i++) {
    const a = hubs.get(path[i - 1]),
      b = hubs.get(path[i]),
      len = Math.hypot(b.x - a.x, b.z - a.z);
    const e = { a, b, len, forest: forestBends.has(a.id) && (forestBends.has(b.id) || b===hubs.get("daark-forest")), dx: b.x - a.x, dz: b.z - a.z };
    edges.push(e);
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      if (!neighbours.has(from.id)) neighbours.set(from.id, []);
      neighbours.get(from.id).push({ to, len });
    }
    // Index the line, rather than the entire bounding box of a diagonal cross-country road.
    const steps = Math.ceil(len / 48);
    for (let j = 0; j < steps; j++) {
      const l = j / steps,
        r = (j + 1) / steps;
      index(
        grid,
        { x: a.x + l * e.dx, z: a.z + l * e.dz },
        { x: a.x + r * e.dx, z: a.z + r * e.dz },
        10,
        e,
      );
    }
  }
for (const station of researchStations)
  index(pads, station, station, 70, station);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function project(x, z, e) {
  const t = clamp(
    ((x - e.a.x) * e.dx + (z - e.a.z) * e.dz) / (e.len * e.len),
    0,
    1,
  );
  const px = e.a.x + t * e.dx,
    pz = e.a.z + t * e.dz;
  return { x: px, z: pz, t, d: Math.hypot(x - px, z - pz) };
}
// The public north road and the new study grounds use the same collision height.
// A dry 5-block right of way stays above sea level on reef and marsh causeways.
export function researchGround(x, z) {
  if (z >= 160 || z < -3890 || x < -1145 || x > 2700) return null;
  const key = cell(x, z),
    nearEdges = grid.get(key),
    stations = pads.get(key);
  if (!nearEdges && !stations) return null;
  let line = Infinity,
    pad = Infinity,
    station,forest=false;
  for (const e of nearEdges ?? []) {
    const d=project(x,z,e).d;
    if(d<line){line=d;forest=e.forest;}
  }
  for (const s of stations ?? []) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < pad) {
      pad = d;
      station = s;
    }
  }
  const factor = clamp(Math.min((line - 2.8) / 5.8, (pad - 11) / 10), 0, 1);
  if (factor >= 1 && pad >= 68) return null;
  return {
    factor: factor * factor * (3 - 2 * factor),
    road: line < 2.3, forest,
    line,
    x,
    z,
    pad,
    station,
  };
}
export function researchSurface(original, g, B) {
  if (g.station && g.pad < 68)
    original = habitatSurface(
      original,
      g.station,
      g.x - g.station.x,
      g.z - g.station.z,
      g.pad,
      B,
    );
  let height = Math.round(14 + (original.height - 14) * g.factor);
  const tidal =
    g.station?.regionId === "impassable-sea" ||
    g.station?.regionId === "rofl-reefs" ||
    original.height < 11;
  let top = original.top;
  if (g.road) {
    if(g.forest) top=Math.sin(g.x*.45+g.z*.07)*Math.cos(g.z*.41)>.51 ? B.stone : B.loam;
    else top=tidal ? B.plank : B.path;
  } else if(g.forest && g.line<3.8) top=B.moss;
  if (g.pad < 10) {
    const surface = {
      sample: B.moss,
      sequence: B.shale,
      channel: B.mud,
      weight: B.stone,
      span: B.path,
    };
    top = tidal ? B.plank : surface[g.station.task];
  }
  // The fitted span crosses a real cut between the iron sockets. Its deck is
  // a solid regional model, so restoring it gives the player a dry crossing.
  if (g.station?.task === "span") {
    const { dx, dz, length } = spanSite(g.station);
    if (
      Math.abs(g.x - g.station.x - dx) < length / 2 - 0.2 &&
      Math.abs(g.z - g.station.z - dz) < 1.25
    ) {
      height = 10;
      top = B.mud;
    }
  }
  return { height, top, biome: original.biome };
}
const routeCosts = new Map();
function towards(goal) {
  if (routeCosts.has(goal.id)) return routeCosts.get(goal.id);
  const costs = new Map([[goal.id, 0]]),
    next = new Map(),
    remaining = new Set([...neighbours.keys()]);
  while (remaining.size) {
    let u = null,
      best = Infinity;
    for (const id of remaining)
      if ((costs.get(id) ?? Infinity) < best) {
        best = costs.get(id);
        u = id;
      }
    if (!u) break;
    remaining.delete(u);
    for (const { to, len } of neighbours.get(u))
      if (best + len < (costs.get(to.id) ?? Infinity)) {
        costs.set(to.id, best + len);
        next.set(to.id, u);
      }
  }
  const answer = { costs, next };
  routeCosts.set(goal.id, answer);
  return answer;
}
const byId = new Map([...hubs.values()].map((node) => [node.id, node]));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const researchGate = hubs.get("city-gate");
export function researchRoute(pos, target) {
  const glade=forestGoal(target.id);
  const s = glade ? forestTrailhead : researchMission(target.id);
  if (!s) return null;
  if(glade && distance(pos,forestTrailhead)<38)return [target];
  const local = researchGround(pos.x, pos.z)?.station;
  if (distance(pos, s) < 15) return researchFootpath(pos, [target], local);
  const { costs, next } = towards(s);
  let nearest = null,
    edge = null;
  for (const e of edges) {
    const p = project(pos.x, pos.z, e);
    if (!nearest || p.d < nearest.d) {
      nearest = p;
      edge = e;
    }
  }
  const stops = [];
  if (nearest.d > 6 && (!local || distance(pos, local) > 35))
    stops.push({
      id: "survey-road",
      name: "Survey road",
      x: nearest.x,
      z: nearest.z,
    });
  const aCost = edge.len * nearest.t + costs.get(edge.a.id),
    bCost = edge.len * (1 - nearest.t) + costs.get(edge.b.id);
  let node = aCost < bCost ? edge.a : edge.b;
  while (node) {
    if (
      distance(pos, node) > (researchMission(node.id) ? 25 : 2) &&
      node.id !== target.id
    )
      stops.push(node);
    if (node.id === s.id) break;
    node = byId.get(next.get(node.id));
  }
  return researchFootpath(pos, [...stops, target], local);
}
export function researchNeighbours(id) {
  const s = researchMission(id);
  if (!s) return [];
  const connected = neighbours.get(s.id) ?? [];
  return connected
    .flatMap(({ to }) => (researchMission(to.id) ? [to] : []))
    .slice(0, 3);
}
