import {
  liftBuilding,
  joinModels,
  drawScenery,
  type Frame,
} from "./scenery.mjs";
import {
  dressStreet,
  sites,
  streetPosition,
  inStreet,
  type Decoration,
} from "./streets.ts";
import { plain, panelUV, SIZE, type Opening } from "./atlas.ts";
import { BufferAttribute, BufferGeometry, Color } from "three";
import { shell } from "./shell.ts";
import type { District, Building } from "./survey.ts";
import type { Look, XY } from "./footprints.ts";
import type { SkyPhase } from "../sun.ts";

type Vertex = [number, number, number]; // east, south, height
type ColorCode = number;
const E = (p: XY, h: number): Vertex => [p[0], p[1], h];
// The same survey mesh is shared by the standalone study and MapLibre.
export function cityGeometry(
  tiles: District[],
  look: Look,
  phase: SkyPhase,
  detail = true,
  focus: XY = [0, 0],
  ornaments = true,
  streets = true,
  anchor: XY = [0, 0],
  scenery?: Frame,
) {
  const paired = joinModels(tiles, scenery);
  tiles = paired.tiles.map((d) =>
    d.outlines ? { ...d, buildings: d.outlines.map(shell) } : d,
  );
  const enhanced = look === "arcade" && detail && ornaments;
  const streetArt = enhanced && streets;
  const decorations: Decoration[] = [];
  const stats = { folds: 0, chimneys: 0, dormers: 0, skylights: 0, panels: 0 };
  const coords: number[] = [];
  const pos: number[] = [],
    col: number[] = [];
  const arcade = look === "arcade",
    classic = look === "classic";
  const night = phase === "night",
    twilight = phase === "dusk" || phase === "dawn";
  const walls = night
    ? [0x615584, 0x535179, 0x68547e, 0x545e90, 0x745481]
    : arcade
      ? [0xfce6cb, 0xe5d6ff, 0xf5c1cb, 0xffdbad, 0xbce7db, 0xf8efea]
      : [0xf3dbbe, 0xffe6c6, 0xe5bfa2, 0xfef1de, 0xd4e1d3];
  const roofs = night
    ? [0x493872, 0x59417b, 0x40375e, 0x754767, 0x465984]
    : arcade
      ? [0xb35675, 0x875999, 0xd86b70, 0x74619e, 0xcb5862, 0x60878a]
      : [0xad5343, 0xb76954, 0xbd6853, 0x914a40, 0x5d7979];
  const trim = night ? 0x32294c : arcade ? 0x563967 : 0x715450;
  const light = night ? 0xffdc86 : 0xfff0cc;
  const slate = night ? 0x366078 : 0x43938b;
  const stone = night ? 0x9284ae : 0xf4deba;
  const accent = night ? 0xf699ff : 0x8034ea;
  const baseColor = night ? 0x544780 : 0xd3c9d7;
  const cache = new Map<number, Color>();
  function tri(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    color: ColorCode,
    shade = 1,
    ta: XY = plain,
    tb: XY = plain,
    tc: XY = plain,
  ) {
    let paint = cache.get(color);
    if (!paint) {
      paint = new Color(color);
      cache.set(color, paint);
    }
    const r = paint.r * shade,
      g = paint.g * shade * (twilight ? 0.82 : 1),
      b1 = paint.b * shade * (twilight ? 0.83 : 1);
    pos.push(a[0], a[2], a[1], b[0], b[2], b[1], c[0], c[2], c[1]);
    coords.push(ta[0], ta[1], tb[0], tb[1], tc[0], tc[1]);
    col.push(r, g, b1, r, g, b1, r, g, b1);
  }
  function quad(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    color: number,
    s = 1,
  ) {
    tri(a, b, c, color, s);
    tri(c, d, a, color, s);
  }
  function wall(a: XY, b: XY, y: number, top: number, color: number, s = 1) {
    quad(E(a, y), E(b, y), E(b, top), E(a, top), color, s);
  }
  function band(
    x: number,
    z: number,
    y: number,
    w: number,
    d: number,
    h: number,
    c: number,
    ratio = 1,
  ) {
    const pts: XY[] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    const points = (r: number, level: number) =>
      pts.map(([u, v]): Vertex => [
        x + (u * w * r) / 2,
        z + (v * d * r) / 2,
        level,
      ]);
    const lo = points(1, y),
      hi = points(ratio, y + h);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(lo[i], lo[j], hi[j], hi[i], c, [0.64, 0.52, 0.9, 1][i]);
    }
    if (ratio > 0) quad(hi[0], hi[1], hi[2], hi[3], c, 1.08);
  }
  function painted(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    name: Opening,
    lit: boolean,
  ) {
    stats.panels++;
    const t = panelUV(name, lit, night);
    tri(a, b, c, 0xffffff, 1, t[0], t[1], t[2]);
    tri(c, d, a, 0xffffff, 1, t[2], t[3], t[0]);
  }
  function chimney(x: number, z: number, y: number, body: number) {
    stats.chimneys++;
    const brick = night ? 0x725075 : 0xb06358;
    band(x, z, y - 1.6, 1.13, 1.14, 3.55, brick);
    band(x, z, y + 1.9, 1.38, 1.39, 0.32, body);
    band(x, z, y + 2.18, 0.92, 0.95, 0.32, trim);
  }
  function dormer(
    [x, z, y]: Vertex,
    dx: number,
    dz: number,
    slope: number,
    face: number,
    roof: number,
    sky: boolean,
  ) {
    const p = (u: number, d: number, h: number): Vertex => [
      x + dz * u + dx * d,
      z - dx * u + dz * d,
      y + h,
    ];
    const roofTop = (a: number, b: number, offset: number) =>
      p(a, b, -b * slope + offset);
    if (sky) {
      stats.skylights++;
      for (const [w, r, h, c] of [
        [0.94, 0.76, 0.1, trim],
        [0.74, 0.61, 0.16, night ? 0xffdb8b : 0x8dbdce],
        [0.055, 0.66, 0.2, trim],
      ]) {
        quad(
          roofTop(-w, r, h),
          roofTop(w, r, h),
          roofTop(w, -r, h),
          roofTop(-w, -r, h),
          c,
        );
      }
      return;
    }
    stats.dormers++;
    const back = -Math.min(2.3, 2.08 / slope);
    const bottom = -0.72 * slope;
    const A = p(-1, 0.62, bottom),
      B = p(1, 0.62, bottom),
      C = p(1, 0.62, 1.1),
      D = p(-1, 0.62, 1.1);
    quad(A, B, C, D, face, 0.94);
    quad(
      p(-1, back, bottom),
      p(1, back, bottom),
      p(1, back, 1.1),
      p(-1, back, 1.1),
      face,
      0.65,
    );
    tri(p(-1, back, 1.1), p(1, back, 1.1), p(0, back, 2.04), face, 0.63);
    tri(C, D, p(0, 0.62, 1.95), face);
    painted(
      p(-0.61, 0.66, bottom + 0.1),
      p(0.61, 0.66, bottom + 0.1),
      p(0.61, 0.66, 1.01),
      p(-0.61, 0.66, 1.01),
      "loft",
      night || twilight,
    );
    for (const side of [-1, 1]) {
      const u = side * 1.17;
      quad(
        p(side, 0.62, bottom),
        p(side, back, bottom),
        p(side, back, 1.1),
        p(side, 0.62, 1.1),
        face,
        0.67,
      );
      quad(
        p(0, 0.86, 2.04),
        p(u, 0.86, 1.05),
        p(u, back, 1.05),
        p(0, back, 2.04),
        roof,
        side > 0 ? 1.58 : 0.62,
      );
      quad(
        p(0, 0.86, 2.04),
        p(u, 0.86, 1.05),
        p(u, 0.86, 0.89),
        p(0, 0.86, 1.88),
        trim,
      );
    }
  }
  function drawBuilding([id, cx, cz, vertices, faces, spans]: Building) {
    const seed = Number(id.slice(-7)),
      cathedral = id === "00000000000100681",
      hall = id === "00000000000100682",
      synagogue = id === "00000000000101758";
    const landmark = cathedral || hall || synagogue;
    const body = classic
      ? baseColor
      : cathedral
        ? night
          ? 0x9b8cb5
          : 0xffe6bf
        : hall
          ? night
            ? 0x906078
            : 0xd29179
          : synagogue
            ? night
              ? 0x977398
              : 0xf4c593
            : walls[seed % walls.length];
    const roof = classic
      ? baseColor
      : cathedral
        ? slate
        : synagogue
          ? night
            ? 0x9e446e
            : 0xcb4353
          : hall
            ? 0x754350
            : roofs[(seed * 13 + 3) % roofs.length];
    const v: Vertex[] = [];
    for (let i = 0; i < vertices.length; i += 3)
      v.push([
        vertices[i] / 10,
        vertices[i + 1] / 10,
        classic ? Math.min(vertices[i + 2] / 10, 16) : vertices[i + 2] / 10,
      ]);

    const dist = Math.hypot(cx / 10 - focus[0], cz / 10 - focus[1]);
    const near = enhanced && (landmark || dist < 180);
    const originX = cx / 10,
      originZ = cz / 10;
    const surface =
      cathedral || synagogue || seed % 8 === 0 ? 1 : seed % 4 === 0 ? 2 : 0;
    const density = Math.min(
      8,
      208 /
        Math.max(
          1,
          ...v.map((p) => Math.hypot(p[0] - originX, p[1] - originZ)),
        ),
    );
    const materialUV = (
      p: Vertex,
      dx: number,
      dz: number,
      flat: boolean,
    ): XY => {
      const x = p[0] - originX,
        z = p[1] - originZ;
      const along = x * dx + z * dz;
      const up = flat ? z * dx - x * dz : p[2] * (cathedral ? 0.48 : 1.28) - 14;
      return [
        ((surface === 1 ? 768 : 256) + along * density) / SIZE,
        ((surface === 2 ? 768 : 256) +
          Math.min(236, Math.max(-236, up * density))) /
          SIZE,
      ];
    };
    // Mark true folds. Triangulation diagonals between coplanar faces never
    // receive a ridge. Work in the same east/south axes as the municipal shell.
    const joins = new Map<number, [number, number, number]>();
    const seats: {
      center: Vertex;
      dx: number;
      dz: number;
      slope: number;
      area: number;
    }[] = [];
    for (let i = 0; i < faces.length; i += 4) {
      const ids = [faces[i], faces[i + 1], faces[i + 2]];
      const a = v[ids[0]],
        b = v[ids[1]],
        c = v[ids[2]],
        q = faces[i + 3];
      const cap = cathedral && Math.min(a[2], b[2], c[2]) > 96;
      const spire = cathedral && Math.min(a[2], b[2], c[2]) >= 55;
      const material = cap && !classic ? light : q > 0 || spire ? roof : body;
      const shade = Math.max(0.29, 0.74 + (Math.abs(q) / 100 - 0.77) * 1.62);
      if (!enhanced || (q < 0 && !spire)) {
        tri(a, b, c, material, shade);
        continue;
      }
      const ux = b[0] - a[0],
        uz = b[1] - a[1],
        uy = b[2] - a[2],
        vx = c[0] - a[0],
        vz = c[1] - a[1],
        vy = c[2] - a[2];
      const sign = ux * vz - uz * vx >= 0 ? 1 : -1;
      const nx = (uz * vy - uy * vz) * sign,
        nz = (uy * vx - ux * vy) * sign,
        ny = Math.abs(ux * vz - uz * vx);
      const n = Math.hypot(nx, nz),
        total = Math.hypot(n, ny);
      if (total < 0.001) continue;
      const flat = n < total * 0.14,
        dx = flat ? 1 : nz / n,
        dz = flat ? 0 : -nx / n;
      tri(
        a,
        b,
        c,
        material,
        shade * 1.14,
        materialUV(a, dx, dz, flat),
        materialUV(b, dx, dz, flat),
        materialUV(c, dx, dz, flat),
      );
      if (!near || flat) continue;
      for (let j = 0; j < 3; j++) {
        const m = ids[j],
          k = ids[(j + 1) % 3],
          h1 = v[m],
          h2 = v[k];
        const len = Math.hypot(h1[0] - h2[0], h1[1] - h2[1]);
        if (len < 2.8) continue;
        const key = Math.min(m, k) * v.length + Math.max(m, k);
        const old = joins.get(key);
        if (!old) {
          joins.set(key, [nx / total, nz / total, ny / total]);
          continue;
        }
        const dot = (old[0] * nx + old[1] * nz + old[2] * ny) / total;
        if (dot > 0.83 || Math.min(h1[2], h2[2]) < 4) continue;
        stats.folds++;
        const w = landmark ? 0.24 : 0.155;
        const rx = ((h2[1] - h1[1]) / len) * w,
          rz = ((h1[0] - h2[0]) / len) * w;
        const lip = (p: Vertex, side: number): Vertex => [
          p[0] + rx * side,
          p[1] + rz * side,
          p[2] + (side ? 0.065 : w + 0.08),
        ];
        for (const side of [-1, 1])
          quad(
            lip(h1, side),
            lip(h2, side),
            lip(h2, 0),
            lip(h1, 0),
            side === 1 ? roof : trim,
            side === 1 ? 1.55 : 0.88,
          );
      }
      const slope = n / ny;
      const radius =
        total /
        (Math.hypot(ux, uz, uy) +
          Math.hypot(vx, vz, vy) +
          Math.hypot(vx - ux, vz - uz, vy - uy));
      if (
        !landmark &&
        total > 38 &&
        slope > 0.28 &&
        slope < 1.38 &&
        radius > 1.28 &&
        Math.min(a[2], b[2], c[2]) > 4
      ) {
        // The triangle incenter provides clearance from hips and roof edges.
        const sides = [
          Math.hypot(vx - ux, vz - uz, vy - uy),
          Math.hypot(vx, vz, vy),
          Math.hypot(ux, uz, uy),
        ];
        const center = [0, 1, 2].map(
          (j) =>
            ((a[j] * sides[0] + b[j] * sides[1] + c[j] * sides[2]) * radius) /
            total,
        ) as Vertex;
        seats.push({ center, dx: nx / n, dz: nz / n, slope, area: total });
      }
    }
    if (classic || !detail) return;
    if (near) {
      seats.sort((a, b) => b.area - a.area);
      const occupied: Vertex[] = [];
      for (const { center, dx, dz, slope } of seats) {
        if (
          occupied.length >= 2 ||
          occupied.some(
            (q) => Math.hypot(q[0] - center[0], q[1] - center[1]) < 5.4,
          )
        )
          continue;
        const [x, z, y] = center;
        if ((seed + occupied.length) % 3 === 1) {
          chimney(x, z, y, body);
        } else dormer(center, dx, dz, slope, body, roof, seed % 3 === 0);
        occupied.push(center);
      }
      if (cathedral) {
        for (const t of [0.18, 0.36, 0.54, 0.72, 0.9]) {
          const x = -24 + 31 * t,
            z = 8.81 + x * 0.205;
          dormer([x, z, 28.29], -0.2, 0.98, 1.14, stone, slate, false);
        }
        band(-23.6, -15.8, 100.3, 0.57, 0.57, 2.4, light);
        band(-23.6, -15.8, 101.45, 2.02, 0.52, 0.45, light);
      }
      if (synagogue) {
        const front = (d: number, h: number, offset = 0.17): Vertex => [
          -323.55 - 0.276 * d + 0.961 * offset,
          90.68 + 0.961 * d + 0.276 * offset,
          h,
        ];
        const frame = (
          u: number,
          w: number,
          y: number,
          top: number,
          kind: Opening,
        ) => {
          painted(
            front(u - w, y),
            front(u + w, y),
            front(u + w, top),
            front(u - w, top),
            kind,
            night || twilight,
          );
        };
        for (const sign of [-1, 1]) {
          frame(4.35 * sign, 0.88, 1.3, 7.4, "round");
          frame(4.35 * sign, 0.88, 10.6, 17.1, "round");
        }
        frame(0, 2.4, 0.1, 8.35, "gate");
        frame(0, 2.78, 11.38, 16.94, "rose");
        for (const y of [8.52, 9.21, 18.3, 19.02])
          quad(
            front(-6.34, y),
            front(6.34, y),
            front(6.34, y + 0.42),
            front(-6.34, y + 0.42),
            y % 1 > 0.5 ? trim : stone,
          );
        // Dress the eight flat faces of each tower, following the survey ring.
        for (const [x, z] of [
          [-322.7, 79.8],
          [-328.5, 100.5],
        ]) {
          const ring = v
            .filter(
              (q) => q[2] === 31.4 && Math.hypot(q[0] - x, q[1] - z) < 5.4,
            )
            .sort(
              (a, b) =>
                Math.atan2(a[1] - z, a[0] - x) - Math.atan2(b[1] - z, b[0] - x),
            );
          if (ring.length !== 8) continue;
          for (let k = 0; k < 8; k++) {
            const l = ring[k],
              r = ring[(k + 1) % 8];
            const pt = (t: number, y: number, f = 1.035): Vertex => [
              x + ((1 - t) * l[0] + t * r[0] - x) * f,
              z + ((1 - t) * l[1] + t * r[1] - z) * f,
              y,
            ];
            for (const h of [20.4, 29.9, 31.2])
              quad(
                pt(0, h),
                pt(1, h),
                pt(1, h + 0.41),
                pt(0, h + 0.41),
                h === 29.9 ? trim : stone,
              );
            painted(
              pt(0.22, 21.81),
              pt(0.78, 21.81),
              pt(0.78, 28.65),
              pt(0.22, 28.65),
              "round",
              night || twilight,
            );
          }
          band(x, z, 40.5, 0.58, 0.58, 1.56, light, 0.12);
        }
      }
      if (hall) {
        for (let i = 0; i < 4; i++)
          dormer(
            [0.1 + 4.5 * i, -79.45 + 0.79 * i, 27.3],
            -0.17,
            0.985,
            1.1,
            stone,
            roof,
            false,
          );
        // Three surveyed gables form the silhouette on the square.
        // Individually sized stone courses follow their actual pitched edges.
        const gable = (x: number, y: number, d = 0.16): Vertex => [
          x,
          -72.34 + 0.1748 * x + d,
          y,
        ];
        const cream = night ? 0xe59a81 : 0xffdc9d;
        for (const [a, mid, b] of [
          [-3.8, 0.4, 4.1],
          [4.1, 6.8, 9.8],
          [9.8, 12.9, 16.8],
        ]) {
          for (const end of [a, b]) {
            quad(
              gable(end, 21.32),
              gable(mid, 25.9),
              gable(mid, 25.5),
              gable(end, 20.92),
              cream,
            );
            quad(
              gable(end, 20.88),
              gable(mid, 25.46),
              gable(mid, 25.3),
              gable(end, 20.72),
              trim,
            );
          }
          painted(
            gable(mid - 0.96, 21.1, 0.23),
            gable(mid + 0.96, 21.1, 0.23),
            gable(mid + 0.96, 23.05, 0.23),
            gable(mid - 0.96, 23.05, 0.23),
            "rose",
            night || twilight,
          );
          band(mid, -72.34 + 0.1748 * mid, 25.59, 0.48, 0.5, 1.16, cream, 0.19);
        }
        for (const x of [-3.48, 4.16, 9.86, 16.48]) {
          const z = -72.34 + 0.1748 * x;
          band(x, z, 0, 0.4, 0.52, 19.5, cream);
          for (const h of [0, 3.8, 7.78, 11.76, 15.74, 19.55])
            band(x, z, h, 0.72, 0.84, 0.38, stone);
        }
        for (const [height, thick, c] of [
          [19.91, 0.37, cream],
          [20.28, 0.13, trim],
          [20.42, 0.22, cream],
        ])
          quad(
            gable(-3.8, height),
            gable(16.8, height),
            gable(16.8, height + thick),
            gable(-3.8, height + thick),
            c,
          );
      }
    }
    if (!landmark && (dist > 300 || pos.length > 1770000)) return;
    // The survey stores rectangular facade spans. A five-sided facade
    // can still have an unobstructed storey block below a varying eave.
    // Accept a ground edge only if both ends have full vertical support.
    let fronts = spans;
    if (near && !landmark) {
      fronts = spans.slice();
      const seen = new Set<number>();
      const edge = (a: number, b: number) =>
        Math.min(a, b) * v.length + Math.max(a, b);
      for (let j = 0; j < spans.length; j += 3)
        seen.add(edge(spans[j], spans[j + 1]));
      const column = new Map<string, number>();
      const key = (a: Vertex, i = 0, j = 0) =>
        Math.round(a[0] * 10) + i + "|" + (Math.round(a[1] * 10) + j);
      for (const q of v)
        if (q[2] > 3.6)
          column.set(key(q), Math.min(column.get(key(q)) ?? Infinity, q[2]));
      // Allow one decimetre of survey rounding at a corner.
      const support = (p: Vertex) =>
        column.get(key(p)) ??
        column.get(key(p, 1)) ??
        column.get(key(p, -1)) ??
        column.get(key(p, 0, 1)) ??
        column.get(key(p, 0, -1)) ??
        0;
      for (let j = 0; j < faces.length; j += 4) {
        if (faces[j + 3] >= 0) continue;
        for (let k = 0; k < 3; k++) {
          const a = faces[j + k],
            b = faces[j + ((k + 1) % 3)],
            tag = edge(a, b);
          const A = v[a],
            B = v[b];
          if (A[2] > 0.5 || B[2] > 0.5 || seen.has(tag)) continue;
          const len = Math.hypot(A[0] - B[0], A[1] - B[1]);
          const high = Math.min(support(A), support(B));
          if (len < 3.6 || len > 45 || high < 3.8) continue;
          fronts.push(a, b, Math.round(high * 10));
          seen.add(tag);
        }
      }
    }
    for (let i = 0; i < fronts.length; i += 3) {
      const [x, z, a] = v[fronts[i]],
        [u, w, b] = v[fronts[i + 1]];
      const h = fronts[i + 2] / 10,
        base = Math.max(a, b);
      const length = Math.hypot(u - x, w - z);
      if (length < 3.6 || h - base < 3.1 || (base > 7 && !landmark)) continue;
      const dx = (u - x) / length,
        dz = (w - z) / length;
      const at = (d: number, offset: number): XY => [
        x + dx * d - dz * offset,
        z + dz * d + dx * offset,
      ];
      const gothic = cathedral && h - base > 10;
      if (near && cathedral && h > 27 && h < 45) continue;
      const n = Math.max(
        1,
        Math.min(
          14,
          Math.floor(length / (near && gothic ? 4.2 : gothic ? 3 : 3.45)),
        ),
      );
      const rows = gothic ? 1 : Math.min(5, Math.round((h - base) / 3.7));
      for (const sign of [-1, 1]) {
        const off = 0.095 * sign;
        wall(
          at(0.08, off),
          at(length - 0.08, off),
          h - 0.34,
          h - 0.03,
          trim,
          0.9,
        );
        if (near && length > 4.5) {
          const lo = at(0.08, off * 1.26),
            hi = at(length - 0.08, off * 1.26);
          wall(lo, hi, h - 0.67, h - 0.34, stone, night ? 0.44 : 0.97);
          wall(lo, hi, base + 0.02, base + 0.53, body, 0.56);
          if (hall || synagogue || gothic || seed % 3 === 0)
            for (let f = 1; f < rows; f++) {
              const mid = base + ((h - base) * f) / rows;
              wall(lo, hi, mid - 0.08, mid + 0.08, stone, 0.85);
              wall(lo, hi, mid - 0.22, mid - 0.08, trim, 0.73);
            }
        }
        for (let j = 0; j < n; j++) {
          const center = ((j + 0.5) * length) / n;
          const half = gothic ? 0.83 : 0.62;
          for (let row = 0; row < rows; row++) {
            const floor = base + ((h - base) * row) / rows;
            const door =
              !gothic &&
              row === 0 &&
              n >= 3 &&
              j === Math.floor(n / 2) &&
              base < 1;
            const y = door ? 0.06 : gothic ? base + 3.1 : floor + 0.83;
            const top = gothic ? h - 3.8 : Math.min(floor + 2.55, h - 0.55);
            if (top - y < 0.55) continue;
            const lit =
              (night || twilight) &&
              (landmark || (seed + row * 2 + j * 3 + i) % 9 < 5);
            if (near) {
              const churchTower = cathedral && h > 47;
              const kind: Opening = door
                ? "gate"
                : churchTower
                  ? "belfry"
                  : gothic
                    ? "glass"
                    : hall || synagogue || (row === rows - 1 && seed % 3 === 0)
                      ? "round"
                      : row === 1 && (j + seed) % 4 === 0
                        ? "ledge"
                        : "house";
              const hw = gothic
                ? Math.min(1.38, (length / n) * 0.39)
                : Math.min(door ? 1.06 : 0.86, (length / n) * 0.38);
              const sill = churchTower
                ? 34
                : gothic
                  ? 4.8
                  : door
                    ? 0.06
                    : y - 0.21;
              const lintel = churchTower
                ? 45
                : gothic
                  ? h - 1.6
                  : Math.min(h - 0.38, top + 0.33);
              if (lintel <= sill + 0.45) continue;
              const L = at(center - hw, off * 1.35),
                R = at(center + hw, off * 1.35);
              painted(
                E(L, sill),
                E(R, sill),
                E(R, lintel),
                E(L, lintel),
                kind,
                lit && !churchTower,
              );
              if (landmark || (seed % 2 === 0 && row === 1)) {
                const wide = hw + 0.18;
                wall(
                  at(center - wide, off * 1.64),
                  at(center + wide, off * 1.64),
                  sill - 0.14,
                  sill + 0.09,
                  stone,
                );
              }
              if (gothic && !churchTower) {
                for (const side of [-1, 1]) {
                  wall(
                    at(center + side * (hw - 0.09), off * 1.7),
                    at(center + side * (hw + 0.13), off * 1.7),
                    sill - 0.48,
                    lintel - 1.7,
                    stone,
                    0.72,
                  );
                }
              }
              continue;
            }
            const glass = lit
              ? j % 3
                ? light
                : 0xffaa64
              : door
                ? trim
                : night
                  ? 0x262742
                  : gothic
                    ? 0x344c70
                    : 0x575778;
            const left = at(center - half, off),
              right = at(center + half, off);
            wall(left, right, y, top, glass);
            if (gothic)
              tri(
                E(left, top),
                E(right, top),
                E(at(center, off), top + 2.5),
                glass,
              );
            if (landmark || n > 3) {
              wall(
                at(center - half - 0.18, off),
                at(center + half + 0.18, off),
                y - 0.18,
                y,
                stone,
              );
              if (gothic || hall)
                wall(
                  at(center - 0.08, off * 1.6),
                  at(center + 0.08, off * 1.6),
                  y,
                  top,
                  trim,
                );
            }
          }
        }
      }
    }
  }
  function renderBuilding(obj: Building) {
    const from = pos.length;
    drawBuilding(obj);
    liftBuilding(pos, from, scenery?.grid, obj[1] / 10, obj[2] / 10);
  }
  if (enhanced) {
    // Give the closest facades priority when the vertex budget is reached.
    const distance = (b: Building) =>
      (b[1] / 10 - focus[0]) ** 2 + (b[2] / 10 - focus[1]) ** 2;
    const buildings = tiles.flatMap((t) => t.buildings);
    buildings.sort(
      (a, b) => distance(a) - distance(b) || Number(a[0]) - Number(b[0]),
    );
    for (const obj of buildings) renderBuilding(obj);
  } else
    for (const tile of tiles)
      for (const obj of tile.buildings) renderBuilding(obj);
  const afterBuildings = pos.length;
  if (!classic)
    for (const tile of tiles) {
      const site = streetArt
        ? sites.find((s) => s.key === tile.key)
        : undefined;
      if (site) {
        const art = dressStreet(tile, phase, quad, tri);
        if (art) decorations.push(art);
      }
      for (let i = 0; i < tile.lights.length; i += 2) {
        const x = tile.lights[i] / 10,
          z = tile.lights[i + 1] / 10;
        if (!detail) continue;
        if (site) {
          const [u, v] = streetPosition(site, x, z);
          if (inStreet(site, u, v)) continue;
        }
        band(x, z, 0, 0.37, 0.37, 4.6, trim);
        band(x, z, 4.6, 1.17, 1.17, 1.16, night || twilight ? 0xffdf7c : light);
        band(x, z, 5.75, 1.55, 1.55, 0.59, trim, 0.14);
        if (arcade) band(x, z, 3.98, 0.78, 0.78, 0.46, accent);
        {
          const d = 1.2;
          quad(
            [x - d, z, 0.045],
            [x, z - d, 0.045],
            [x + d, z, 0.045],
            [x, z + d, 0.045],
            night ? 0xab795a : twilight ? 0xf9cf76 : 0xc3ac98,
          );
        }
      }
      for (let i = 0; i < tile.trees.length; i += 2) {
        const x = tile.trees[i] / 10,
          z = tile.trees[i + 1] / 10;
        const k =
          0.74 + 0.48 * ((Math.abs(Math.round(x * 30 + z * 70)) % 137) / 137);
        const leaf = night ? 0x245564 : arcade ? 0x339777 : 0x769654;
        const tip = night ? 0x488579 : arcade ? 0x90d697 : 0xabc975;
        band(x, z, 0, 0.91, 0.91, 4 * k, trim);
        band(x, z, 2.6 * k, 5.4 * k, 5.4 * k, 4 * k, leaf, arcade ? 1 : 0.73);
        band(
          x - 0.46,
          z - 0.3,
          6.6 * k,
          3.8 * k,
          3.8 * k,
          2.1 * k,
          tip,
          arcade ? 1 : 0.3,
        );
        if (detail && arcade)
          band(x + 2 * k, z + 0.65, 3.7 * k, 2.8 * k, 3 * k, 2.86 * k, leaf);
      }
      if (tile.key !== "2_2") continue;
      // The survey locates the tower. Stylised clock faces follow its orientation.
      for (const sign of [-1, 1]) {
        const at = (x: number, z: number): XY => [
          -23.6 + 0.98 * x - 0.2 * z,
          -15.8 + 0.2 * x + 0.98 * z,
        ];
        const p = (u: number, o: number) => at(u, sign * o);
        for (const [w, o, c] of [
          [2.3, 6.55, trim],
          [1.94, 6.64, light],
        ]) {
          wall(p(-w, o), p(w, o), 52 - w, 52 + w, c);
        }
        wall(p(-0.14, 6.72), p(0.14, 6.72), 51.8, 53.42, trim);
        wall(p(-0.1, 6.75), p(1.3, 6.75), 51.8, 52.13, trim);
      }
      if (arcade) {
        for (let n = 0; n < 4; n++)
          for (let d = 0; d < 7; d++) {
            const x = 7 - d,
              z = d;
            band(
              18 + [x, z, -x, -z][n],
              42 + [z, -x, -z, x][n],
              0.11,
              1.13,
              1.13,
              0.14,
              d % 3 === 0 ? 0xff83e6 : accent,
            );
          }
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            for (let i = 0; i < 3; i++)
              band(
                18 + x * (1 + i),
                42 + z * (3 - i),
                0.13,
                0.9,
                0.9,
                0.12,
                night ? 0x82fffc : 0x8739e8,
              );
      }
    }
  // Offline studies can include a separate line overlay. Live clients
  // leave it undefined and keep their original vector roads and labels.
  for (const tile of tiles)
    if (tile.studyRoutes) {
      const lines = tile.studyRoutes;
      for (let i = 0; i < lines.length; i += 5) {
        const x = lines[i] / 10,
          z = lines[i + 1] / 10,
          u = lines[i + 2] / 10,
          w = lines[i + 3] / 10;
        const d = Math.hypot(u - x, w - z);
        if (d < 0.1) continue;
        const dx = (u - x) / d,
          dz = (w - z) / d;
        const lane = (half: number, h: number, ink: number) => {
          const p = (a: number, b: number): Vertex => [
            x + a * dx - b * dz,
            z + a * dz + b * dx,
            h,
          ];
          const ext = Math.min(half * 0.56, d * 0.4);
          quad(
            p(-ext, -half),
            p(-ext, half),
            p(d + ext, half),
            p(d + ext, -half),
            ink,
          );
        };
        const half = lines[i + 4] / 20;
        lane(
          half + 0.72,
          -0.12,
          night ? 0x433859 : arcade ? 0xf9dfc2 : 0xf9eed6,
        );
        lane(half, -0.05, night ? 0x39314f : arcade ? 0xc1abbd : 0xc2b7ae);
        if (half > 3.5) lane(0.085, -0.04, night ? 0xaf9658 : 0xfff1bc);
      }
    }
  // Finish all triangles before freezing ANY attribute for WebGL.
  drawScenery(tri, pos, scenery, paired.models, detail, phase, afterBuildings);
  const geo = new BufferGeometry();
  geo.userData.details = stats;
  geo.userData.streets = decorations;
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(coords), 2));
  // Subtract before float conversion so remote windows and roof trim
  // retain millimetre precision even hundreds of km from the survey origin.
  if (anchor[0] || anchor[1])
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] -= anchor[0];
      pos[i + 2] -= anchor[1];
    }
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  return geo;
}
