import { windcutPath } from "../../server/layer/windcut-reach.mjs";

type Place = (x: number, z: number, turn?: number, floor?: number) => void;
type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: number,
  solid?: boolean,
) => void;
const chalk = 0xf0ddbf,
  ivory = 0xffedc9,
  apricot = 0xcf9976,
  lilac = 0xa38d9f;
const shadow = 0x715f77,
  ochre = 0xbc8b54,
  teal = 0x499896,
  pine = 0x47665d;
const waterGlass = 0x88c7bb,
  darkWood = 0x675245,
  hemp = 0xbda672,
  soot = 0x403d51;
const windRose = 0xde787e;

export function dressWindcut(
  place: Place,
  box: Box,
  ground: (x: number, z: number) => number,
) {
  // Staggered horizontal beds let the salt erode into shoulders, necks and
  // capstones. Both massive feet of the arch share the native collider grid.
  function stack(
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
    lean: number,
    foot?: number,
  ) {
    place(x, z, 0, foot);
    const beds = [
      1, 0.96, 0.84, 0.87, 0.77, 0.7, 0.64, 0.58, 0.61, 0.54, 0.46, 0.4,
    ];
    const band = height / beds.length;
    for (let i = 0; i < beds.length; i++) {
      const f = beds[i],
        dx = lean * (i / (beds.length - 1)),
        shake = Math.sin(i * 2.4 + x) * 0.16;
      const col =
        i < 2
          ? shadow
          : i < 4
            ? lilac
            : i % 5 === 0
              ? apricot
              : i === 11
                ? ivory
                : chalk;
      box(
        dx + shake,
        (i + 0.5) * band,
        Math.sin(i * 0.6) * 0.17,
        width * f,
        band + 0.025,
        depth * f,
        col,
        true,
      );
      if (i === 4 || i === 8)
        box(
          dx + shake,
          (i + 1) * band - 0.05,
          0.09,
          width * f + 0.14,
          0.12,
          depth * f + 0.1,
          i === 4 ? apricot : ivory,
        );
    }
  }
  const archY = 15;
  stack(101.8, 94.6, 6.1, 5.4, 9.8, 0.6, archY);
  stack(101.2, 108.1, 6.7, 5.4, 8.6, -0.35, 12.7);
  // Face west towards the approach. Corbel inward along Z above head height;
  // the silhouette is an eroded natural opening rather than a rectangular door.
  place(101.6, 101.4, 0, archY);
  const layers = [
    [5.3, 5.35, 3.0, 2.5, 1.05],
    [5.1, -5.5, 2.75, 2.8, 1.05],
    [6.35, 4.55, 3.05, 3.3, 1.08],
    [6.1, -4.65, 2.8, 3.55, 1.0],
    [7.45, 3.58, 2.95, 3.6, 1.2],
    [7.18, -3.55, 2.85, 3.8, 1.15],
    [8.45, 2.55, 3.05, 3.35, 1.0],
    [8.25, -2.6, 3.3, 3.6, 1.15],
    [9.02, 0.08, 3.4, 4.0, 1.05],
    [9.66, -0.62, 2.8, 4.6, 0.62],
  ];
  for (const [y, z, w, d, h] of layers)
    box(0, y, z, w, h, d, y > 9 ? ivory : y < 6.5 ? lilac : chalk, true);
  // Strands of sea-kelp on the lower, shaded face record an old high-water line.
  for (let n = 0; n < 7; n++) {
    place(101 + (n % 2) * 0.24, 105.6 + n * 0.34, 0, 13.25);
    box(-1.82, 1.8 + (n % 3) * 0.24, 0, 0.22, 1.65, 0.19, n % 2 ? pine : teal);
  }
  for (const [x, z, w, d, h, l] of [
    [47, 82, 4.2, 3.5, 3.8, 0.35],
    [57, 76, 5.5, 4.6, 7.0, -0.6],
    [63, 80, 3.15, 3.7, 5.3, 1.1],
    [77, 75, 8, 5.8, 9.1, 1.6],
    [87, 82, 6.2, 5.2, 11.3, -1.2],
    [89, 77, 3.8, 4, 7.2, -0.3],
    [114, 83, 5.2, 4.8, 8.5, 1.2],
    [120, 88, 4.4, 4.4, 6.2, -0.3],
    [112, 116, 3.8, 4.5, 4.4, 0.5],
    [70, 115, 3.3, 3.8, 3.8, 0.4],
    [50, 108, 2.9, 3.1, 3.8, -0.35],
  ])
    stack(x, z, w, d, h, l);

  // Short signal buoys share the camp's cream/red survey cloth.
  for (const [x, z] of [
    [33, 87],
    [47, 91],
    [59, 89],
    [69, 99],
    [83, 109],
    [94, 100],
  ]) {
    place(x, z);
    box(0, 0.18, 0, 0.88, 0.36, 0.88, shadow, true);
    box(0, 1.12, 0, 0.24, 1.92, 0.24, darkWood, true);
    box(0, 1.86, 0, 0.32, 0.29, 0.32, ivory);
    box(0.42, 1.72, 0, 0.68, 0.37, 0.08, windRose);
    box(0.77, 1.84, 0, 0.27, 0.16, 0.08, windRose);
  }

  // Salt crystals grow along the creek. The brackish margins have upright
  // reeds with separate amber seed-heads and blue-green blades.
  for (let n = 0; n < 56; n++) {
    const x = 46 + ((n * 23) % 76),
      z = 78 + ((n * 17) % 47);
    const y = ground(x, z);
    if (y > 20 || windcutPath.some((p) => Math.hypot(x - p.x, z - p.z) < 5))
      continue;
    place(x, z, 0, y);
    if (n % 3 === 0) {
      for (let j = 0; j < 3; j++) {
        const h = 0.32 + ((n + j * 7) % 8) * 0.11;
        box(
          (j - 1) * 0.33,
          h * 0.5,
          ((j + n) % 3) * 0.16,
          0.25,
          h,
          0.25,
          j === 1 ? waterGlass : ivory,
        );
        box(
          (j - 1) * 0.33,
          h + 0.071,
          ((j + n) % 3) * 0.16,
          0.12,
          0.14,
          0.12,
          ivory,
        );
      }
    } else {
      for (let j = 0; j < 4; j++) {
        const h = 0.46 + ((j + n) % 7) * 0.14;
        box(
          (j - 1.5) * 0.22,
          h * 0.5,
          ((j + n) % 3) * 0.13,
          0.095,
          h,
          0.11,
          j % 2 ? teal : pine,
        );
        box(
          (j - 1.5) * 0.22,
          h + 0.1,
          ((j + n) % 3) * 0.13,
          0.16,
          0.26,
          0.15,
          ochre,
        );
      }
    }
  }

  // The creek piles carry a crooked deck out of the marsh. Its separated
  // salvaged boards, iron nails and lashed uprights read from the approach.
  const deckWood = [0x8e7364, 0xa38673, 0xb99c81, 0x998074];
  for (let i = 0; i < 21; i++) {
    const x = 77.5 + i * 0.56;
    const a = windcutPath[x < windcutPath[7].x ? 6 : 7];
    const b = windcutPath[x < windcutPath[7].x ? 7 : 8];
    const z = a.z + (b.z - a.z) * ((x - a.x) / (b.x - a.x));
    place(x, z, 0, 15);
    box(0, -0.06, 0, 0.53, 0.15, 3.2 + (i % 3) * 0.09, deckWood[i % 4]);
    for (const side of [-1, 1]) {
      box(0.08, 0.021, side * 1.27, 0.08, 0.025, 0.08, soot);
      if (i % 5 !== 0) continue;
      box(0, -0.95, side * 1.65, 0.26, 3.6, 0.27, darkWood, true);
      box(0, 0.62, side * 1.65, 0.31, 0.1, 0.31, hemp);
      box(0, 0.77, side * 1.65, 0.31, 0.1, 0.31, hemp);
    }
  }

  // One continuous wet groove carrying transverse tread blocks. The field
  // table and the exposed wheel sit outside the clear walking centreline.
  for (let i = 5; i < windcutPath.length; i++) {
    const a = windcutPath[i - 1],
      b = windcutPath[i],
      steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.52);
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t - 0.91;
      place(x, z, 0, 15.018);
      box(0, 0.013, 0, 0.73, 0.025, 0.67, 0xb49984);
      if (j % 3 === 0) {
        box(0, 0.031, 0, 0.25, 0.045, 0.53, soot);
        box(0.19, 0.033, 0.12, 0.19, 0.046, 0.18, shadow);
      }
    }
  }
  // Long poles, lashings and cloth fly over the field table, visible above the reeds.
  place(60, 89, 0, 15);
  for (const dx of [-2, 2]) {
    box(dx, 1.6, -0.68, 0.21, 3.2, 0.21, darkWood, true);
    box(dx, 2.9, -0.68, 0.28, 0.14, 0.28, hemp);
  }
  box(0, 3.0, -0.68, 4.45, 0.14, 0.18, darkWood);
  for (let i = 0; i < 8; i++) {
    const h = 2.88 - 0.31 * Math.sin((Math.PI * i) / 7);
    box(
      -1.78 + i * 0.51,
      h,
      -0.64,
      0.54,
      0.1,
      1.55,
      i % 4 === 0 ? windRose : ivory,
    );
    box(
      -1.78 + i * 0.51,
      h - 0.17,
      0.14,
      0.54,
      0.28,
      0.1,
      i % 4 === 0 ? windRose : ivory,
    );
  }
}
// The field table and the pressed survey plate are clickable world objects.
export function windcutDesk(
  group: import("three").Group,
  batch: (
    boxes: [number, number, number, number, number, number, number][],
  ) => unknown,
  site: string,
) {
  type Part = [number, number, number, number, number, number, number];
  const parts: Part[] = [];
  if (site === "windcut-survey") {
    for (const dx of [-0.8, 0.8])
      for (const dz of [-0.42, 0.42])
        parts.push([dx, 0.49, dz - 2.2, 0.16, 0.97, 0.16, darkWood]);
    parts.push(
      [0, 1.03, -2.2, 2.23, 0.16, 1.27, ochre],
      [-0.38, 1.15, -2.26, 0.89, 0.05, 0.64, ivory],
      [0.51, 1.18, -2.11, 0.53, 0.12, 0.27, soot],
    );
    for (let i = 0; i < 3; i++)
      parts.push([-0.65 + i * 0.26, 1.19, -2.26, 0.09, 0.05, 0.39, shadow]);
  } else {
    parts.push(
      [0, 0.33, -1.85, 0.55, 0.65, 0.49, shadow],
      [0, 0.73, -1.85, 1.28, 0.17, 0.8, ochre],
    );
    for (let i = 0; i < 3; i++)
      parts.push([-0.4 + i * 0.39, 0.834, -1.85, 0.12, 0.07, 0.51, ivory]);
  }
  batch(parts);
  group.name = site;
}
