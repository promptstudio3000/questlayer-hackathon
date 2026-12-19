import type { SkyPhase } from "../sun.ts";
import type { District } from "./survey.ts";

type P = [number, number, number];
type Quad = (a: P, b: P, c: P, d: P, paint: number, shade?: number) => void;
type Tri = (a: P, b: P, c: P, paint: number, shade?: number) => void;
export type StreetSite = {
  key: string;
  x: number;
  z: number;
  a: number;
  b: number;
  left: number;
  north: number;
  width: number;
  height: number;
};
export const sites: StreetSite[] = [
  {
    key: "2_2",
    x: 0,
    z: 0,
    a: 1,
    b: 0.215,
    left: -66,
    north: -77,
    width: 136,
    height: 175,
  },
  {
    key: "1_2",
    x: -323.55,
    z: 90.68,
    a: 0.961,
    b: 0.276,
    left: -2,
    north: -50,
    width: 42,
    height: 100,
  },
];
export const groundPoint = (s: StreetSite, u: number, v: number, h = 0): P => [
  s.x + s.a * u - s.b * v,
  s.z + s.b * u + s.a * v,
  h,
];
export function streetPosition(s: StreetSite, x: number, z: number) {
  const k = s.a * s.a + s.b * s.b;
  return [
    ((x - s.x) * s.a + (z - s.z) * s.b) / k,
    ((z - s.z) * s.a - (x - s.x) * s.b) / k,
  ];
}
export type Decoration = {
  site: StreetSite;
  lights: [number, number, number, number][];
  props: Record<string, number>;
};
// The municipal survey fixes the shells and lights. All furniture and shop signs
// below are original game scenery, independent of the POI and activity sources.
export function dressStreet(
  tile: District,
  phase: SkyPhase,
  quad: Quad,
  tri: Tri,
) {
  const s = sites.find((p) => p.key === tile.key);
  if (!s) return;
  const night = phase === "night",
    dim = night || phase === "dusk" || phase === "dawn";
  const props = { shops: 0, benches: 0, trees: 0, beds: 0, lanterns: 0 };
  const lights: Decoration["lights"] = [];
  const iron = night ? 0x211c3e : 0x433653,
    wood = night ? 0x92556c : 0xc57148,
    honey = night ? 0xc88059 : 0xfaa661;
  const gold = night ? 0xffbe66 : 0xf7b557,
    ivory = night ? 0xf9cd99 : 0xfff0cc,
    leaf = night ? 0x22615b : 0x389c6e;
  const deep = night ? 0x193849 : 0x206458,
    tip = night ? 0x4d9f72 : 0x97d961;
  function local(u: number, v: number, yaw = 0) {
    const ca = Math.cos(yaw),
      sa = Math.sin(yaw);
    const p = (a: number, b: number, h: number) =>
      groundPoint(s!, u + ca * a - sa * b, v + sa * a + ca * b, h);
    // Each stepped shape is open underneath and uses directional face colours.
    function box(
      x: number,
      z: number,
      y: number,
      w: number,
      d: number,
      h: number,
      c: number,
      taper = 1,
    ) {
      const X = w * 0.5,
        Z = d * 0.5;
      const a = p(x - X, z - Z, y),
        b = p(x + X, z - Z, y),
        q = p(x + X, z + Z, y),
        r = p(x - X, z + Z, y);
      const A = p(x - X * taper, z - Z * taper, y + h),
        B = p(x + X * taper, z - Z * taper, y + h),
        Q = p(x + X * taper, z + Z * taper, y + h),
        R = p(x - X * taper, z + Z * taper, y + h);
      quad(a, b, B, A, c, 0.55);
      quad(b, q, Q, B, c, 0.62);
      quad(q, r, R, Q, c, 0.92);
      quad(r, a, A, R, c, 0.8);
      if (taper) quad(A, B, Q, R, c, 1.14);
    }
    const plaque = (
      x: number,
      z: number,
      y: number,
      w: number,
      h: number,
      c: number,
    ) => {
      quad(
        p(x - w / 2, z, y),
        p(x + w / 2, z, y),
        p(x + w / 2, z, y + h),
        p(x - w / 2, z, y + h),
        c,
      );
    };
    return { box, p, plaque };
  }
  function bench(u: number, v: number, angle = 0) {
    props.benches++;
    const { box } = local(u, v, angle);
    for (const x of [-1.16, 1.16]) {
      box(x, 0, 0.03, 0.17, 0.81, 0.56, iron);
      box(x, -0.34, 0.4, 0.14, 0.15, 1.04, iron);
      box(x, 0.19, 0.56, 0.14, 0.15, 0.4, iron);
      box(x, -0.04, 0.9, 0.16, 0.68, 0.11, iron);
    }
    for (let i = 0; i < 3; i++)
      box(0, -0.22 + i * 0.27, 0.57, 2.95, 0.225, 0.13, i === 1 ? honey : wood);
    for (let i = 0; i < 2; i++)
      box(0, -0.345, 0.86 + i * 0.31, 2.95, 0.12, 0.246, i ? honey : wood);
  }
  function bed(u: number, v: number, len: number, angle: number, kind = 0) {
    props.beds++;
    const { box, p } = local(u, v, angle);
    const clay = night ? 0x98647a : 0xbf6654;
    box(0, 0, 0.02, len - 0.19, 0.84, 0.64, clay, 1.11);
    box(0, 0, 0.61, len + 0.16, 1.14, 0.18, ivory);
    box(0, 0, 0.78, len, 1, 0.46, leaf, 0.85);
    const petals = kind
      ? [0xffac45, 0xffd871, 0xfff4b4]
      : [0xff6492, 0xec3878, 0xffdec6];
    // Two crossing petals and a cap keep the silhouette at oblique angles.
    for (let i = 0; i < Math.floor(len * 2.35); i++) {
      const x = -len * 0.5 + 0.2 + i * 0.43,
        z = i % 2 ? 0.21 : -0.16,
        h = 1.38 + 0.086 * (i % 3);
      const c = petals[(i + kind) % 3];
      quad(
        p(x - 0.15, z - 0.15, h),
        p(x + 0.15, z - 0.15, h),
        p(x + 0.15, z + 0.15, h),
        p(x - 0.15, z + 0.15, h),
        c,
        1.12,
      );
      quad(
        p(x - 0.15, z, 1.2),
        p(x + 0.15, z, 1.2),
        p(x + 0.15, z, h),
        p(x - 0.15, z, h),
        c,
      );
      quad(
        p(x, z - 0.15, 1.2),
        p(x, z + 0.15, 1.2),
        p(x, z + 0.15, h),
        p(x, z - 0.15, h),
        c,
        0.87,
      );
    }
  }
  function tree(u: number, v: number, id: number, scale = 1) {
    props.trees++;
    const { box } = local(u, v, (id % 5) * 0.11);
    const planter = night ? 0x725877 : 0x99717a;
    box(0, 0, 0.035, 1.92, 1.92, 0.76, planter, 1.13);
    box(0, 0, 0.786, 2.32, 2.32, 0.22, ivory);
    box(0, 0, 1, 1.95, 1.95, 0.1, deep);
    box(0, 0, 1.02, 0.52, 0.52, 3 * scale, night ? 0x573455 : 0x815042, 0.72);
    for (const i of [-1, 1])
      box(i * 0.37, 0, 1.1 + 1.3 * scale, 0.52, 0.32, 0.78, wood, 0.77);
    const base = 1 + 1.65 * scale;
    const c = id % 3 === 0 ? (night ? 0x267973 : 0x37ad8a) : leaf;
    const top = id % 3 === 0 ? (night ? 0x50ac98 : 0x85e2a2) : tip;
    // Interlocking clusters, each stepped from shade to sunlit tips.
    for (const [x, z, r, h] of [
      [-0.95, 0.1, 0.76, 0],
      [0.94, -0.1, 0.8, 0.27],
      [0.1, 0.95, 0.66, 0.08],
      [0.1, -0.93, 0.7, 0.36],
      [0, 0, 1.04, 1.04],
    ]) {
      const k = r * scale;
      const y = base + h * scale;
      box(x * scale, z * scale, y, 1.82 * k, 1.76 * k, 0.65 * k, deep, 1.2);
      box(
        x * scale,
        z * scale,
        y + 0.62 * k,
        2.22 * k,
        2.18 * k,
        1.16 * k,
        c,
        0.96,
      );
      box(
        (x - 0.17) * scale,
        z * scale,
        y + 1.77 * k,
        1.76 * k,
        1.75 * k,
        0.72 * k,
        top,
        0.84,
      );
      if (h > 1)
        box(
          (x - 0.27) * scale,
          (z - 0.1) * scale,
          y + 2.46 * k,
          1.08 * k,
          1.03 * k,
          0.23 * k,
          top,
        );
    }
  }
  function lamp(u: number, v: number) {
    props.lanterns++;
    const { box } = local(u, v);
    box(0, 0, 0.02, 0.94, 0.94, 0.24, iron);
    box(0, 0, 0.23, 0.69, 0.69, 0.99, iron, 0.7);
    box(0, 0, 1.16, 0.52, 0.52, 0.14, gold);
    box(0, 0, 1.29, 0.29, 0.29, 3.54, iron, 0.78);
    box(0, 0, 4.27, 0.55, 0.55, 0.19, gold);
    box(0, 0, 4.48, 0.5, 0.5, 0.31, iron, 2.4);
    box(0, 0, 4.79, 0.93, 0.93, 1.1, dim ? 0xffdc80 : ivory, 1.12);
    for (const a of [-0.47, 0.47])
      for (const b of [-0.47, 0.47]) box(a, b, 4.77, 0.092, 0.092, 1.16, iron);
    box(0, 0, 5.91, 1.44, 1.44, 0.55, iron, 0.24);
    box(0, 0, 6.45, 0.24, 0.24, 0.27, gold, 0.5);
    lights.push([u, v, 7.8, 1]);
  }
  function terrace(u: number, v: number, colour: number) {
    const { box, p } = local(u, v);
    for (const side of [-1, 1]) {
      box(1.03 * side, 0, 0.03, 0.56, 0.61, 0.56, iron);
      box(1.03 * side, 0, 0.56, 0.74, 0.72, 0.14, wood);
      box(1.38 * side, 0, 0.62, 0.12, 0.72, 0.74, honey);
    }
    box(0, 0, 0.02, 0.37, 0.37, 0.97, iron);
    box(0, 0, 0.98, 1.44, 1.36, 0.16, ivory);
    box(0, 0, 1.1, 0.1, 0.1, 2.24, iron);
    const dot = (i: number, r: number, h: number) =>
      p(r * Math.sin((Math.PI * i) / 4), r * Math.cos((Math.PI * i) / 4), h);
    for (let i = 0; i < 8; i++) {
      const a = dot(i, 1.9, 2.92),
        b = dot(i + 1, 1.9, 2.92),
        c = i % 2 ? ivory : colour;
      tri(a, b, p(0, 0, 3.62), c, 0.87 + 0.19 * Math.cos(i * 0.79));
      quad(a, b, dot(i + 1, 1.9, 2.65), dot(i, 1.9, 2.65), c, 0.81);
    }
    box(0, 0, 3.61, 0.14, 0.14, 0.19, gold);
  }
  function chalkboard(u: number, v: number, angle: number) {
    const { box, plaque } = local(u, v, angle);
    for (const a of [-0.47, 0.47]) {
      box(a, -0.2, 0, 0.1, 0.13, 1.64, wood);
      box(a, 0.25, 0, 0.1, 0.13, 1.64, honey);
    }
    box(0, 0.22, 0.33, 1.08, 0.1, 1.31, wood);
    plaque(0, 0.289, 0.45, 0.89, 1.07, 0x213f49);
    for (const [w, h] of [
      [0.5, 1.29],
      [0.69, 1.06],
      [0.55, 0.91],
      [0.67, 0.76],
    ])
      plaque(0, 0.305, h, w, 0.067, h > 1.2 ? gold : ivory);
  }
  function shop(
    u: number,
    v: number,
    width: number,
    angle: number,
    kind: number,
  ) {
    props.shops++;
    const { box, plaque, p } = local(u, v, angle);
    const main = [0xd94e62, 0x13867c, 0x7245a3, 0xba5737][kind];
    const colour = night
      ? [0x8e355d, 0x1b696b, 0x633884, 0x8b3c58][kind]
      : main;
    const trim = night ? 0x382344 : 0x543544;
    box(0, 0.15, 0.03, width, 0.56, 3.45, trim);
    box(0, 0.44, 0.15, width, 0.14, 0.52, colour);
    const pane = (width - 2.85) * 0.5;
    for (const side of [-1, 1]) {
      const x = side * (1.14 + pane * 0.5);
      plaque(x, 0.465, 0.69, pane, 2.12, dim ? 0xf4964a : 0x396177);
      plaque(x, 0.49, 1.46, pane - 0.1, 1.24, dim ? 0xffcb70 : 0x6595ab);
      plaque(x, 0.52, 2.15, pane - 0.11, 0.47, dim ? 0xffe6a3 : 0x98c1c6);
      for (let f = 0; f <= 3; f++)
        box(x + (f / 3 - 0.5) * pane, 0.51, 0.66, 0.1, 0.14, 2.19, trim);
      for (const h of [0.65, 2.08, 2.72])
        box(x, 0.5, h, pane + 0.12, 0.19, 0.1, h === 0.65 ? ivory : trim);
      for (let i = 0; i < 5; i++) {
        const d = x + (pane * (i - 2)) / 6;
        box(
          d,
          0.51,
          0.77,
          0.24,
          0.19,
          0.4 + 0.18 * (i % 2),
          [honey, gold, colour, tip, ivory][i],
        );
      }
    }
    plaque(0, 0.5, 0.09, 1.9, 2.82, wood);
    plaque(0, 0.53, 0.73, 1.54, 1.82, dim ? 0xffbb60 : 0x345368);
    box(0, 0.56, 0.06, 0.105, 0.12, 2.64, trim);
    box(0.27, 0.63, 0.95, 0.16, 0.16, 0.31, gold);
    box(0, 0.53, 0.02, 2.33, 0.81, 0.12, ivory);
    const stripes = Math.round(width * 0.65) * 2 + 1;
    for (let i = 0; i < stripes; i++) {
      const a = width * (i / stripes - 0.5),
        b = a + width / stripes;
      const c = i % 2 ? ivory : colour;
      quad(p(a, 0.3, 3.58), p(b, 0.3, 3.58), p(b, 2, 2.86), p(a, 2, 2.86), c);
      quad(
        p(a, 2, 2.86),
        p(b, 2, 2.86),
        p(b, 2, i % 2 ? 2.54 : 2.44),
        p(a, 2, i % 2 ? 2.54 : 2.44),
        c,
        0.8,
      );
    }
    // A projecting wrought-iron bracket, brass border and pixel enamel emblem.
    const sx = width * 0.5 - 0.52;
    box(sx, 0.99, 4.17, 0.16, 2.49, 0.18, iron);
    box(sx, 2.02, 3.9, 0.13, 0.14, 0.38, iron);
    box(sx, 2.12, 2.47, 1.62, 0.24, 1.54, iron);
    box(sx, 2.12, 2.57, 1.44, 0.27, 1.34, gold);
    box(sx, 2.12, 2.65, 1.28, 0.32, 1.18, colour);
    const motif = [
      [
        "0101000",
        "0010100",
        "0000000",
        "1111111",
        "1111101",
        "1111111",
        "0111000",
      ],
      [
        "0001000",
        "0011100",
        "0111110",
        "1111111",
        "0001000",
        "0011100",
        "0111110",
      ],
      [
        "0000000",
        "1100011",
        "1111111",
        "1110111",
        "1110111",
        "1101011",
        "0000000",
      ],
      [
        "0001000",
        "0011100",
        "0111110",
        "1111111",
        "0111110",
        "0011100",
        "0001000",
      ],
    ][kind];
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 7; i++)
        if (motif[j][i] === "1")
          plaque(
            sx + (i - 3) * 0.153,
            2.294,
            3.16 + (3 - j) * 0.144,
            0.156,
            0.148,
            ivory,
          );
    for (const dir of [-1, 1]) {
      const x = dir * width * 0.336;
      box(x, 0.24, 4.03, 1.95, 0.58, 0.36, wood);
      box(x, 0.24, 4.32, 2.1, 0.62, 0.22, deep);
      for (let f = 0; f < 6; f++)
        box(
          x + (f - 2.5) * 0.32,
          0.42,
          4.48,
          0.29,
          0.26,
          0.23 + (f % 2) * 0.16,
          f % 3 ? (kind === 1 ? gold : 0xff617f) : tip,
        );
    }
    lights.push([u, v + 1.3, 5.75, 1.15]);
  }
  for (let i = 0; i < tile.lights.length; i += 2) {
    const [u, v] = streetPosition(
      s,
      tile.lights[i] / 10,
      tile.lights[i + 1] / 10,
    );
    if (inStreet(s, u, v)) lamp(u, v);
  }
  if (s.key === "2_2") {
    // The local axes follow the east and west sides of Republic Square.
    shop(7.23, -70.27, 8.48, -0.112, 0);
    shop(16.85, -71.24, 5.89, -0.102, 1);
    shop(27.5, -72.33, 11.88, -0.114, 2);
    shop(-24.68, -68.1, 6.4, -0.052, 1);
    shop(-46.6, -67.59, 12.76, -0.024, 3);
    chalkboard(12.03, -67.5, 0.23);
    chalkboard(23.23, -68.5, -0.51);
    chalkboard(-42.25, -64.7, 0.34);
    terrace(5.34, -66.17, 0xec625c);
    terrace(10.03, -66.24, 0xec625c);
    terrace(-26, -63.7, 0x23ac99);
    for (const u of [-48, -32, -20, 1, 14, 24, 33, 48]) {
      const v = -63.98 - 0.052 * u;
      tree(u, v, Math.round(u + 51), 0.89 + (Math.abs(u) % 5) * 0.064);
      if (u !== 1 && u !== 33)
        bed(u + 2.8, v - 0.16, 2.84, -0.06, u > 0 ? 1 : 0);
    }
    for (const u of [-40, -26, -14, 6, 18, 29, 41]) {
      bench(u, -51.8 - 0.052 * u, Math.PI);
      bed(u + 3.46, -51.8 - 0.052 * (u + 3.46), 2.83, -0.052, u === 18 ? 1 : 0);
    }
    for (const a of [-1, 1]) {
      const angle = a * Math.PI * 0.5;
      const u = a === 1 ? 46.5 : -45.5;
      for (const v of [-32, -13, 8, 23, 41, 58]) {
        tree(u, v, Math.round(v + 50), 0.88 + (Math.abs(v) % 7) * 0.038);
        bench(u, v + 3.7, angle);
        bed(u, v - 3, 2.77, angle, a === 1 ? 1 : 0);
      }
    }
    for (const u of [-41, -23, -5, 13, 31, 43]) {
      bench(u, 70, Math.PI);
      bed(u + 3.2, 70, 2.51, 0, 1);
    }
    for (const u of [-34, -20, -7, 7, 23, 36]) {
      bench(u, 23, Math.PI);
      bed(u + 3.3, 23, 2.8, 0);
    }
    for (const u of [-43, -24, -14, 0, 13, 30, 45])
      for (const d of [-1, 1]) {
        const { box } = local(u + d * 1.72, -53.28 - 0.052 * (u + d * 1.72));
        box(0, 0, 0, 0.34, 0.34, 0.83, iron);
        box(0, 0, 0.73, 0.39, 0.39, 0.12, gold);
        box(0, 0, 0.85, 0.39, 0.39, 0.17, iron, 0.42);
      }
  } else {
    for (const sign of [-1, 1]) {
      for (const v of [10.5, 23, 36]) {
        tree(6.6, v * sign, Math.round(v * 2), 1.14);
        bed(6.5, (v + 2.43) * sign, 2.35, Math.PI * 0.5);
        bench(6.1, (v - 3.1) * sign, -Math.PI * 0.5);
      }
    }
  }
  return { site: s, lights, props };
}
export function inStreet(s: StreetSite, u: number, v: number) {
  return (
    u > s.left && u < s.left + s.width && v > s.north && v < s.north + s.height
  );
}
