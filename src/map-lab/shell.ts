// Compact regional records store only decimetre outlines and roof parameters.
// Tessellation runs with the other scene work in the map worker.
import { ShapeUtils, Vector2 } from "three";
import type { Building } from "./survey.ts";
import type { XY } from "./footprints.ts";
export type Outline = [number, number, number, number, number[][]];
type V = [number, number, number];

export function shell([id, eave, rise, form, raw]: Outline): Building {
  const rings: XY[][] = raw.map((r) => {
    const a: XY[] = [];
    for (let i = 0; i < r.length; i += 2) a.push([r[i], r[i + 1]]);
    return a;
  });
  const outer = rings[0],
    x = outer.map((p) => p[0]),
    z = outer.map((p) => p[1]);
  const cx = Math.round((Math.min(...x) + Math.max(...x)) / 2);
  const cz = Math.round((Math.min(...z) + Math.max(...z)) / 2);
  const vertices: number[] = [],
    faces: number[] = [],
    spans: number[] = [];
  const index = new Map<string, number>();
  const vertex = (v: V) => {
    const key = v.join(",");
    const known = index.get(key);
    if (known !== undefined) return known;
    const i = vertices.length / 3;
    index.set(key, i);
    vertices.push(...v);
    return i;
  };
  function face(a: V, b: V, c: V, roof: boolean) {
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2],
      i = c[0] - a[0],
      j = c[1] - a[1],
      k = c[2] - a[2];
    const nx = v * k - j * w,
      nz = w * i - k * u,
      ny = u * j - i * v,
      n = Math.hypot(nx, nz, ny);
    if (n < 0.1) return;
    const light =
      77 + ((ny < 0 && roof ? -1 : 1) * 21 * (nx - nz) + 14 * Math.abs(ny)) / n;
    faces.push(
      vertex(a),
      vertex(b),
      vertex(c),
      (roof ? 1 : -1) * Math.round(light),
    );
  }
  // Orient the ridge along the longest exterior edge. Split roof triangles
  // on that axis, so recessed façades and courtyards keep their real shape.
  const length = (a: XY, b: XY) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let j = 0,
    dist = 0;
  for (let i = 0; i < outer.length; i++) {
    const len = length(outer[i], outer[(i + 1) % outer.length]);
    if (len > dist) {
      dist = len;
      j = i;
    }
  }
  const a = outer[j],
    b = outer[(j + 1) % outer.length];
  const normal = (p: XY) =>
    ((p[0] - a[0]) * (a[1] - b[1]) + (p[1] - a[1]) * (b[0] - a[0])) / dist;
  const offsets = outer.map(normal),
    low = Math.min(...offsets),
    high = Math.max(...offsets),
    half = (high - low) / 2;
  const side = (p: XY) => normal(p) - low - half;
  const at = (p: XY, h: number): V => [
    Math.round(p[0] * 1000) / 1000,
    Math.round(p[1] * 1000) / 1000,
    Math.round(h),
  ];
  const gable = rise > 0 && form === 1 && half > 1;
  const top = (p: XY) =>
    at(
      p,
      eave + (gable ? rise * Math.max(0, 1 - Math.abs(side(p)) / half) : 0),
    );
  function cross(p: XY, q: XY): XY {
    const t = side(p) / (side(p) - side(q));
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  }
  for (const ring of rings)
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length],
        A = at(p, 0),
        B = at(q, 0),
        C = top(q),
        D = top(p);
      face(A, B, C, false);
      face(A, C, D, false);
      if (gable && side(p) * side(q) < 0) face(D, C, top(cross(p, q)), false);
      if (eave >= 31 && length(p, q) >= 36 && length(p, q) <= 650)
        spans.push(vertex(A), vertex(B), eave);
    }
  if (rise > 0 && form === 2 && outer.length === 4 && rings.length === 1) {
    const [A, B, C, D] = [0, 1, 2, 3].map((i) => outer[(i + j) % 4]);
    const ridge = (p: XY, q: XY): V => {
      const t = Math.min(0.5, (0.4 * length(p, q)) / dist);
      return at(
        [
          (p[0] + q[0]) * (0.5 - t) + cx * 2 * t,
          (p[1] + q[1]) * (0.5 - t) + cz * 2 * t,
        ],
        eave + rise,
      );
    };
    const L = ridge(A, D),
      R = ridge(B, C);
    face(top(A), top(B), R, true);
    face(top(A), R, L, true);
    face(top(C), top(D), L, true);
    face(top(C), L, R, true);
    face(top(D), top(A), L, true);
    face(top(B), top(C), R, true);
  } else {
    const outline = rings.map((r) => r.map(([x, z]) => new Vector2(x, z)));
    const pts = rings.flat();
    for (const tri of ShapeUtils.triangulateShape(
      outline[0],
      outline.slice(1),
    )) {
      const poly = tri.map((i) => pts[i]);
      if (!gable) {
        face(top(poly[0]), top(poly[1]), top(poly[2]), true);
        continue;
      }
      for (const sign of [-1, 1]) {
        const clipped: XY[] = [];
        for (let i = 0; i < 3; i++) {
          const p = poly[i],
            q = poly[(i + 1) % 3];
          if (side(p) * sign >= 0) clipped.push(p);
          if (side(p) * side(q) < 0) clipped.push(cross(p, q));
        }
        for (let i = 2; i < clipped.length; i++)
          face(top(clipped[0]), top(clipped[i - 1]), top(clipped[i]), true);
      }
    }
  }
  return [String(id), cx, cz, vertices, faces, spans];
}
