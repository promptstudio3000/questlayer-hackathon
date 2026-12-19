// Imports use project-relative paths. Only mounted for non-classic looks.
import { local, geographic } from "./footprints.ts";
import {
  sites,
  ground,
  sampleGrid,
  nearScenery,
  terrainSession,
  setView,
  declutter,
  emitMonument,
  renderFeatures,
} from "./landmark-kit.mjs";
const rockKeys = new Set(["brana", "panska", "adr", "prach"]);
import { readViews, subscribeViews } from "./views.ts";
// Label anchors follow the stylised silhouettes in the local Mercator plane.
const tops = {
  tyn: 80,
  petrov: 82,
  plzen: 101,
  cerna: 70,
  kv: 34,
  strekov: 27,
  jested: 98,
  bila: 71,
  zelena: 57,
  jih: 24,
  ol: 99,
  ova: 86,
  bata: 78,
  karl: 65,
  krum: 54,
  hlub: 49,
  trosky: 61,
  barb: 47,
  loket: 33,
  bouz: 51,
  brana: 22,
  adr: 58,
  prach: 48,
  panska: 13,
  snez: 21,
};
const select = sites.map((s) => ({ ...s, xy: local([s.lon, s.lat]) }));
const props = new Set([
  "rock",
  "cliff",
  "guide",
  "stone",
  "arch",
  "citywalls",
  "monument",
]);
const keyIds = new Set(sites.map((s) => s.id));
// Curated OSM identifiers are explicit, including the national packet
// IDs of multipolygon parts. Never remove a neighbour by proximity.
export function joinModels(tiles, snapshot) {
  if (!snapshot) return { tiles, models: [] };
  const models = [],
    omit = new Set();
  const { records, focus } = snapshot;
  const ids = new Map(
    tiles.flatMap((t) => (t.outlines || []).map((o) => [o[0], o])),
  );
  const points = new Map(records.map((p) => [p.id, p]));
  for (const site of select) {
    const [x, z] = site.xy;
    if (site.key === "plzen" || Math.hypot(x - focus[0], z - focus[1]) > 340)
      continue;
    const hit = points.get(site.id);
    if (!hit || Math.hypot(x - hit.x / 10, z - hit.z / 10) > 55) continue;
    if (site.omit.length && !site.omit.some((id) => ids.has(id))) continue;
    for (const id of site.omit) omit.add(id);
    models.push({
      key: site.key,
      x,
      z,
      heading: (site.angle * Math.PI) / 180,
      scale: site.scale,
      rock: rockKeys.has(site.key),
    });
  }
  // Small roof lanterns above mapped churches beyond the featured sites.
  // Keep the actual walls, roof outline, eaves and courtyard intact.
  let ornaments = 0;
  for (const p of records) {
    if (
      ornaments === 14 ||
      !["cathedral", "church", "chapel"].includes(p.k) ||
      !p.g ||
      !p.b
    )
      continue;
    const id =
      typeof p.id === "number"
        ? p.id
        : p.id[0] === "r"
          ? 4e12 + 1000 * Number(p.id.slice(1))
          : null;
    const parcel = ids.get(id);
    if (!parcel || omit.has(id) || parcel[4].length !== 1) continue;
    const x = p.x / 10,
      z = p.z / 10;
    if (
      models.some((m) => Math.hypot(m.x - x, m.z - z) < 40) ||
      Math.hypot(x - focus[0], z - focus[1]) > 250
    )
      continue;
    const path = parcel[4][0];
    let inside = false;
    for (let i = 0, j = path.length - 2; i < path.length; j = i, i += 2) {
      if (
        path[i + 1] > p.z !== path[j + 1] > p.z &&
        p.x <
          ((path[j] - path[i]) * (p.z - path[i + 1])) /
            (path[j + 1] - path[i + 1]) +
            path[i]
      )
        inside = !inside;
    }
    if (!inside) continue;
    const scale = Math.min(1, Math.min(p.dx, p.dz) / 150);
    if (!(scale > 0.24)) continue;
    models.push({
      key: p.k === "chapel" ? "chapel" : "church",
      x,
      z,
      heading: 0,
      scale,
      base: (parcel[1] + parcel[2] * 0.55) / 10,
    });
    ornaments++;
  }
  if (!omit.size) return { tiles, models };
  return {
    tiles: tiles.map((t) =>
      t.outlines
        ? { ...t, outlines: t.outlines.filter((o) => !omit.has(o[0])) }
        : t,
    ),
    models,
  };
}
// Attach foundations to hillsides but keep roof ridges and windows level.
export function liftBuilding(pos, offset, grid, x, z) {
  if (!grid) return;
  const base = ground(grid, x, z);
  for (let i = offset; i < pos.length; i += 3)
    pos[i + 1] +=
      pos[i + 1] < 0.2
        ? Math.min(base, ground(grid, pos[i], pos[i + 2])) - 0.25
        : base;
}
export function drawScenery(
  tri,
  pos,
  snapshot,
  models,
  detail,
  phase,
  afterBuildings,
) {
  if (!snapshot) return;
  const { records, focus, grid } = snapshot;
  const light = phase === "night" ? 0.42 : phase === "day" ? 1 : 0.79;
  if (grid)
    for (let i = afterBuildings; i < pos.length; i += 3)
      pos[i + 1] += ground(grid, pos[i], pos[i + 2]);
  const paint = (a, b, c, k, s = 1) => tri(a, b, c, k, s * light);
  for (const m of models) {
    const base = ground(grid, m.x, m.z) + (m.base || 0);
    const settle = (p) =>
      grid && p[2] <= base + 0.05 && !m.base
        ? [p[0], p[1], Math.min(p[2], ground(grid, p[0], p[1]) - 0.35)]
        : p;
    emitMonument(
      (a, b, c, k, s) => paint(settle(a), settle(b), settle(c), k, s),
      m.key,
      m.x,
      m.z,
      base,
      m.heading,
      m.scale,
      detail,
    );
  }
  renderFeatures(
    paint,
    records.filter(
      (p) =>
        !models.some(
          (m) =>
            m.rock &&
            Math.hypot(m.x - p.x / 10, m.z - p.z / 10) < 38 &&
            p.k !== "guide",
        ),
    ),
    grid,
    focus,
    detail,
  );
}
function candidates(rows, map, root) {
  const rootFocus = local(map.getCenter().toArray());
  const list = [],
    seen = new Set(),
    zoom = map.getZoom();
  const poi = {
    city: 1,
    town: 1,
    castle: 2,
    cathedral: 2,
    church: 3,
    tower: 3,
    peak: 2,
    suburb: 4,
    quarter: 4,
    square: 3,
    arch: 1,
    rock: 4,
    cliff: 4,
    view: 3,
    monastery: 3,
    ruins: 3,
    village: 2,
    guide: 3,
    townhall: 3,
    neighbourhood: 5,
    locality: 5,
    saddle: 4,
    city_gate: 2,
    monument: 4,
  };
  const icons = {
    guide: "↟",
    peak: "▲",
    view: "◉",
    castle: "♜",
    cathedral: "✦",
    church: "✦",
    rock: "◆",
    arch: "◆",
  };
  const offsets = select.map((s) => ({
    k: "featured",
    n: s.name,
    height: tops[s.key] * s.scale,
    x: s.xy[0] * 10,
    z: s.xy[1] * 10,
    d: 0,
  }));
  for (const p of [...offsets, ...rows]) {
    if (!p.n || p.n.length > 55 || seen.has(p.n) || keyIds.has(p.id)) continue;
    if (
      p.k === "featured" &&
      Math.hypot(p.x / 10 - rootFocus[0], p.z / 10 - rootFocus[1]) > 1950
    )
      continue;
    const weight = p.k === "featured" ? 0 : poi[p.k];
    if (
      weight == null ||
      (weight >= 4 && zoom < 15.2) ||
      (weight >= 3 && zoom < 14.5)
    )
      continue;
    const { x: u, y: y0 } = map.project(geographic([p.x / 10, p.z / 10]));
    const rise =
      zoom >= 15.8 && p.height
        ? (p.height *
            Math.sin((map.getPitch() * Math.PI) / 180) *
            512 *
            2 ** zoom) /
          25870000
        : 0;
    const v = y0 - Math.min(Math.max(0, y0 - 94), rise);
    if (u < 0 || v < 0 || u > root.clientWidth || v > root.clientHeight)
      continue;
    seen.add(p.n);
    const title =
      (icons[p.k] ? icons[p.k] + " " : "") +
      p.n +
      (p.k === "peak" && p.e > 0 ? " · " + Math.round(p.e) + " m" : "");
    list.push({
      title,
      post: p.k === "guide",
      u,
      v,
      rank: weight * 100000 + p.d,
      w: Math.min(212, Math.ceil(title.length * 7 + 24)),
      h: 25,
    });
  }
  return list;
}
export function mountScenery(map, root, base) {
  const labels = document.createElement("div");
  labels.className = "ql-site-labels";
  labels.setAttribute("aria-hidden", "true");
  root.append(labels);
  let key = "",
    serial = 0,
    rows = [],
    abort,
    notify,
    stop,
    disposed = false,
    stamp = 0,
    header,
    cacheKey = "",
    previous;
  const rootURL = new URL(base + "ql-sites-08/", document.baseURI);
  const cache = new Map();
  function hide() {
    labels.style.visibility = "hidden";
  }
  function layout() {
    if (disposed || map.isMoving() || !key || labels.hidden) return;
    const bounds = root.getBoundingClientRect();
    const blocked = [
      { x: 0, y: 0, w: bounds.width, h: 67 },
      { x: 0, y: bounds.height - 115, w: bounds.width, h: 115 },
    ];
    for (const node of root.querySelectorAll(
      ".maplibregl-marker,.quest-map-pin,.player-marker,.quest-route-stop,.zone-totem-marker,.maplibregl-ctrl,.actor-marker",
    )) {
      const r = node.getBoundingClientRect();
      if (r.width && r.height)
        blocked.push({
          x: r.x - bounds.x - 6,
          y: r.y - bounds.y - 5,
          w: r.width + 12,
          h: r.height + 10,
        });
    }
    const spots = declutter(
      candidates(rows, map, root),
      bounds.width,
      bounds.height,
      blocked,
      bounds.width < 530 ? 3 : 6,
    );
    labels.replaceChildren();
    for (const b of spots) {
      const el = document.createElement("span");
      el.textContent = b.title;
      el.className = b.post ? "post" : b.rank < 1 ? "hero" : "";
      Object.assign(el.style, {
        left: b.x + "px",
        top: b.y + "px",
        width: b.w + "px",
      });
      const lead = document.createElement("i"),
        dx = b.x + b.w / 2 - b.u,
        dy = (b.y > b.v ? b.y : b.y + b.h) - b.v;
      Object.assign(lead.style, {
        left: b.u + "px",
        top: b.v + "px",
        height: Math.hypot(dx, dy) + "px",
        transform: "rotate(" + Math.atan2(-dx, dy) + "rad)",
      });
      labels.append(lead, el);
    }
    labels.style.visibility = "visible";
  }
  let request = 0,
    near = false,
    hasObjects = false;
  function options() {
    if (disposed) return;
    const mode = readViews();
    labels.hidden = !mode.names;
    if (near && mode.pitch && request !== mode.request) {
      request = mode.request;
      setView(map, mode.pitch);
    }
    if ((!near || !mode.relief) && stop) {
      stop();
      stop = undefined;
      previous = undefined;
      stamp++;
      notify?.();
    } else if (near && mode.relief && !stop && !map.getTerrain()) {
      try {
        stop = terrainSession(
          map,
          [rootURL.href + "terrain/{z}/{x}/{y}.png"],
          '<a href="https://amos.fav.zcu.cz/projects/pigeon/data/srtm3-cze/">NASA SRTM3 · ZČU</a>',
        );
        previous = undefined;
        stamp++;
        notify?.();
      } catch {
        stop = undefined;
      }
    }
    layout();
  }
  async function load() {
    if (disposed) return;
    const focus = local(map.getCenter().toArray()),
      [x, z] = focus;
    const [lon, lat] = map.getCenter().toArray();
    near =
      map.getProjection().type === "mercator" &&
      map.getZoom() >= 8 &&
      lon >= 12 &&
      lon < 19 &&
      lat >= 48.45 &&
      lat <= 51.15;
    options();
    if (!near || map.getZoom() < 13) {
      abort?.abort();
      key = "";
      hasObjects = false;
      rows = [];
      serial++;
      hide();
      return;
    }
    const u = Math.round(x / 150) * 150,
      v = Math.round(z / 150) * 150;
    const next = u + "_" + v;
    if (key === next) {
      layout();
      return;
    }
    abort?.abort();
    abort = new AbortController();
    const { signal } = abort;
    key = next;
    hasObjects = false;
    rows = [];
    serial++;
    hide();
    try {
      if (!header) {
        const res = await fetch(new URL("index.json", rootURL), { signal });
        if (!res.ok) throw Error("No scenery index");
        const data = await res.json();
        if (signal.aborted) return;
        header = data;
      }
      const needed = [];
      for (
        let i = Math.floor((u - 1450) / 4000);
        i <= Math.floor((u + 1450) / 4000);
        i++
      )
        for (
          let j = Math.floor((v - 1450) / 4000);
          j <= Math.floor((v + 1450) / 4000);
          j++
        ) {
          const name = i + "_" + j;
          if (header.tiles[name]) needed.push(name);
        }
      await Promise.all(
        needed.map(async (name) => {
          if (cache.has(name)) return;
          const r = await fetch(
            new URL(header.revision + "/" + name + ".bin", rootURL),
            { signal },
          );
          if (!r.ok || !r.body) throw Error("Scenery unavailable");
          const a = await new Response(
            r.body.pipeThrough(new DecompressionStream("gzip")),
          ).json();
          if (!Array.isArray(a) || signal.aborted) return;
          cache.set(name, a);
        }),
      );
      if (signal.aborted || disposed) return;
      for (const name of cache.keys())
        if (cache.size > 12 && !needed.includes(name)) cache.delete(name);
      rows = nearScenery(cache, [u, v], 1430);
      hasObjects = rows.some(
        (r) => r.d < 535 && (props.has(r.k) || keyIds.has(r.id)),
      );
      serial++;
      notify?.();
      layout();
    } catch {
      if (!signal.aborted) {
        key = "";
        rows = [];
        serial++;
        notify?.();
        layout();
      }
    }
  }
  function idle() {
    if (disposed) return;
    if (map.getTerrain() && map.getZoom() >= 15.8) {
      const [lon, lat] = map.getCenter().toArray();
      const d = [
        [0.004, 0.003],
        [-0.004, -0.003],
        [0.004, -0.003],
        [-0.004, 0.003],
        [0, 0],
        [0.001, 0],
        [0, 0.001],
        [-0.001, 0],
        [0, -0.001],
      ]
        .map(([x, y]) =>
          Math.round((map.queryTerrainElevation([lon + x, lat + y]) || 0) * 4),
        )
        .join("/");
      if (previous !== d) {
        previous = d;
        stamp++;
        notify?.();
      }
    }
    layout();
  }
  const unsubscribe = subscribeViews(options);
  map.on("movestart", hide);
  map.on("moveend", load);
  map.on("idle", idle);
  map.on("resize", layout);
  load();
  return {
    onRefresh(fn) {
      notify = fn;
    },
    get revision() {
      return serial + "_" + stamp;
    },
    hasProps() {
      return hasObjects;
    },
    snapshot(focus) {
      const key = focus.join("_") + "_" + stamp + "_" + serial;
      if (cacheKey !== key) {
        cacheKey = key;
        this.data = {
          focus,
          records: rows.filter(
            (r) => Math.hypot(r.x / 10 - focus[0], r.z / 10 - focus[1]) < 410,
          ),
          grid: sampleGrid(map, geographic, focus),
        };
      }
      return this.data;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      abort?.abort();
      cache.clear();
      labels.remove();
      map.off("movestart", hide);
      map.off("moveend", load);
      map.off("idle", idle);
      map.off("resize", layout);
      unsubscribe();
      stop?.();
    },
  };
}
