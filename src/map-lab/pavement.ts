import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
} from "three";
import { groundPoint, type Decoration } from "./streets.ts";
import type { SkyPhase } from "../sun.ts";

export type Pavement = {
  decoration: Decoration;
  width: number;
  height: number;
  colour: Uint8Array<ArrayBuffer>;
};
export const PPM = 8;
// A single top-down light map per pilot site. Bake when switching the look
// or sky phase. Do not sample the map, use a remote canvas or shade every frame.
export function bakePavement(
  decoration: Decoration,
  geometry: BufferGeometry,
  phase: SkyPhase,
): Pavement {
  const { site: s, lights } = decoration;
  const square = s.key === "2_2",
    night = phase === "night",
    dim = phase === "dusk" || phase === "dawn";
  const width = s.width * PPM,
    height = s.height * PPM,
    n = width * height;
  const colour = new Uint8Array(n * 4);
  const occlusion = new Uint8Array(n),
    glow = new Uint8Array(n);
  const k = PPM / (s.a * s.a + s.b * s.b);
  const pos = geometry.getAttribute("position").array;
  // Project triangles onto the zero-height survey plane. Use scan lines
  // so a roof and the walls below it cast only one shadow.
  const hx = night ? 0.21 : dim ? 0.81 : 0.56,
    hz = night ? -0.13 : dim ? -0.47 : -0.33;
  const ca = k * s.a,
    cb = k * s.b;
  const offsetX = -s.x * ca - s.z * cb - s.left * PPM;
  const offsetY = s.x * cb - s.z * ca - s.north * PPM;
  const sx = (i: number) =>
    offsetX + pos[i] * ca + pos[i + 2] * cb + pos[i + 1] * (hx * ca + hz * cb);
  const sy = (i: number) =>
    offsetY - pos[i] * cb + pos[i + 2] * ca + pos[i + 1] * (hz * ca - hx * cb);
  for (let i = 0; i < pos.length; i += 9) {
    let a = sx(i),
      b = sx(i + 3),
      c = sx(i + 6);
    if (Math.min(a, b, c) > width || Math.max(a, b, c) < 0) continue;
    let y = sy(i),
      z = sy(i + 3),
      w = sy(i + 6);
    if (Math.min(y, z, w) > height || Math.max(y, z, w) < 0) continue;
    if (z < y) {
      let tmp = y;
      y = z;
      z = tmp;
      tmp = a;
      a = b;
      b = tmp;
    }
    if (w < z) {
      let tmp = z;
      z = w;
      w = tmp;
      tmp = b;
      b = c;
      c = tmp;
    }
    if (z < y) {
      let tmp = y;
      y = z;
      z = tmp;
      tmp = a;
      a = b;
      b = tmp;
    }
    if (w - y < 0.1) continue;
    const ab = (b - a) / (z - y || 1),
      bc = (c - b) / (w - z || 1),
      ac = (c - a) / (w - y);
    for (let j = Math.max(0, Math.ceil(y)); j < Math.min(w, height); j++) {
      const l = j < z ? a + (j - y) * ab : b + (j - z) * bc,
        r = a + (j - y) * ac;
      const x1 = Math.max(0, Math.ceil(Math.min(l, r))),
        x2 = Math.min(width, Math.ceil(Math.max(l, r)));
      if (x2 > x1) occlusion.fill(255, width * j + x1, width * j + x2);
    }
  }
  // Two separable passes blend contacts over a fraction of a metre.
  const soft = new Uint8Array(n);
  const radius = night ? 5 : 3;
  for (let j = 0; j < height; j++) {
    const off = j * width;
    let sum = 0;
    for (let i = -radius; i < width; i++) {
      if (i + radius < width) sum += occlusion[off + i + radius];
      if (i > radius) sum -= occlusion[off + i - radius - 1];
      if (i >= 0) soft[off + i] = sum / (radius * 2 + 1);
    }
  }
  for (let i = 0; i < width; i++) {
    let sum = 0;
    for (let j = -radius; j < height; j++) {
      if (j + radius < height) sum += soft[(j + radius) * width + i];
      if (j > radius) sum -= soft[(j - radius - 1) * width + i];
      if (j >= 0) {
        const q = j * width + i;
        occlusion[q] = 0.28 * occlusion[q] + (0.72 * sum) / (radius * 2 + 1);
      }
    }
  }
  if (dim || night)
    for (const [u, v, r, power] of lights) {
      const x = (u - s.left) * PPM,
        y = (v - s.north) * PPM,
        radius = r * PPM;
      for (
        let j = Math.max(0, Math.floor(y - radius));
        j < Math.min(y + radius, height);
        j++
      )
        for (
          let i = Math.max(0, Math.floor(x - radius));
          i < Math.min(x + radius, width);
          i++
        ) {
          const d = Math.max(0, 1 - Math.hypot(i - x, j - y) / radius);
          const h = j * width + i;
          glow[h] = Math.min(255, glow[h] + 255 * d * d * power);
        }
    }
  // A clay granite apron, setts along the lane, and a continuous brass
  // inlay. The colour of each stone comes from its world position.
  const palette = night
    ? [
        0x514b78, 0x645677, 0x373457, 0x897494, 0x2a274b, 0x927c86, 0x544d78,
        0x695486, 0x504265, 0x2b3146,
      ]
    : dim
      ? [
          0xe6b7a5, 0xeec6ac, 0x937588, 0xf2ccaa, 0x735978, 0xffce81, 0xcf9d95,
          0xb27679, 0xbd929a, 0x546074,
        ]
      : [
          0xf3ddbf, 0xffe6c6, 0xb9a6ac, 0xffedcd, 0x7d6878, 0xf7bb67, 0xd3c0ae,
          0xc17b73, 0xdebbb1, 0x65727a,
        ];
  const rnd = (x: number, y: number) => {
    let a = Math.imul(x + 4891, 374761393) ^ Math.imul(y + 7523, 668265263);
    a = Math.imul(a ^ (a >>> 13), 1274126177);
    return ((a ^ (a >>> 16)) & 255) / 255;
  };
  for (let j = 0; j < height; j++) {
    const v = s.north + j / PPM;
    for (let i = 0; i < width; i++) {
      const u = s.left + i / PPM,
        q = j * width + i;
      // Distances measured inwards from the four carriageway centrelines.
      const north = v + 58 + 0.052 * u,
        west = u + 56,
        east = 57 - u,
        south = 78 - v;
      const side = square
        ? Math.min(west, east, north, south)
        : Math.max(14.5 - u, u - 28.5);
      const along = square ? (side === east || side === west ? v : u) : v;
      // Four approach streets join the perimeter beyond the corners.
      const road = square
        ? Math.min(
            Math.abs(side),
            west < 0 || east < 0 ? Math.abs(north) : Infinity,
            south < 0 ? Math.min(Math.abs(west), Math.abs(east)) : Infinity,
            west < 0 || east < 0 ? Math.abs(south) : Infinity,
          )
        : side;
      const onStreet = road < 3.72;
      let kind = onStreet ? 2 : side < 0 || side < 7.7 ? 1 : 0;
      let tone = 0,
        saturation = 0;
      if (onStreet) {
        // Stagger the short rows into shallow fans, with two offset courses.
        const lane = (along + 170) * PPM;
        const arc = ((lane % 34) - 17) / 17;
        const row = Math.floor(road * PPM + arc * arc * 3 + 80);
        const dx = Math.floor(lane) + (Math.floor(row / 4) % 2) * 3;
        const r = rnd(Math.floor(dx / 6), Math.floor(row / 4));
        tone = (r - 0.5) * 23;
        saturation = (r - 0.5) * 10;
        if (dx % 6 === 0 || row % 4 === 0) tone -= 15;
        else if (row % 4 === 1) tone += 8;
        if (road > 3.32) {
          kind = 4;
          tone = road < 3.48 ? 12 : -6;
        }
        if (road > 2.65 && road < 3.24 && (along + 96) % 12 < 0.96) {
          kind = 9;
          tone = (Math.floor(lane) % 2) * 31 - 14;
        }
        if (!square && Math.abs(Math.abs(u - 21.5) - 3.4) < 0.16) kind = 5;
      } else {
        const row = Math.floor(j / 9),
          dx = i + (row % 2) * 6;
        const r = rnd(Math.floor(dx / 12), row);
        tone = (r - 0.5) * 13;
        saturation = (r - 0.5) * 6;
        if (j % 9 === 0 || dx % 12 === 0) tone -= 11;
        if (j % 9 === 1 || dx % 12 === 1) tone += 4;
        if (road < 4.37) {
          kind = road < 3.91 ? 4 : 3;
          tone = Math.floor((along + 160) * PPM) % 9 === 0 ? -27 : 0;
        } else if (road < 4.7) kind = 6;
        else if (Math.abs(road - 6.64) < 0.16) kind = 8;
        if (square && side > 7.72) {
          const x = Math.abs(((u + 132) % 12) - 6),
            y = Math.abs(((v + 156) % 12) - 6);
          if (x > 5.72 || y > 5.72) kind = 6;
          if (x + y > 10.9) kind = x + y > 11.46 ? 3 : 7;
          if (side < 8.88) {
            const loz =
              Math.abs(((along + 200) % 2) - 1) + Math.abs(side - 8.3);
            kind = side < 7.94 || side > 8.68 ? 4 : loz < 0.42 ? 5 : 7;
          }
          if (Math.abs(v - 62) < 2.9) {
            kind = Math.abs(v - 62) < 2.56 ? 8 : 4;
            if (Math.abs(Math.abs(v - 62) - 1.21) < 0.14) kind = 9;
          }
          const rx = u - 25.83,
            ry = v - 36.45;
          const oct = Math.max(
            Math.abs(rx),
            Math.abs(ry),
            0.706 * (Math.abs(rx) + Math.abs(ry)),
          );
          if (oct > 8.4 && oct < 9.3) kind = oct > 8.78 && oct < 9.05 ? 5 : 4;
          if (oct < 8.4) kind = 3;
        }
      }
      if (
        square &&
        Math.abs(north) < 3.28 &&
        (Math.abs(u + 7.5) < 2.05 || Math.abs(u - 37) < 2.05)
      ) {
        if ((north + 4) % 1.03 < 0.55) {
          kind = 1;
          tone *= 0.52;
        }
      }
      tone = (tone + rnd(i, j) * 5 - 2.5) * (night ? 0.6 : 1);
      const col = palette[kind],
        shadow = (occlusion[q] / 255) * (night ? 0.17 : dim ? 0.38 : 0.31);
      const amber = (glow[q] / 255) * (night ? 1 : 0.53);
      const channel = (v: number) => Math.min(255, Math.max(0, v));
      colour[q * 4] = channel(
        ((col >> 16) + tone + saturation) * (1 - shadow) + amber * 172,
      );
      colour[q * 4 + 1] = channel(
        (((col >> 8) & 255) + tone) * (1 - shadow * 0.99) + amber * 104,
      );
      colour[q * 4 + 2] = channel(
        ((col & 255) + tone - saturation) * (1 - shadow * 0.59) + amber * 26,
      );
      colour[q * 4 + 3] = 255;
    }
  }
  return { decoration, width, height, colour };
}
export function streetMesh(p: Pavement) {
  const { site: s } = p.decoration;
  const texture = new DataTexture(p.colour, p.width, p.height);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  const geo = new BufferGeometry();
  const pts = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const pos = pts.flatMap(([i, j]) => {
    const [x, z] = groundPoint(s, s.left + s.width * i, s.north + s.height * j);
    return [x, 0.019, z];
  });
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(pts.flat()), 2));
  geo.setIndex([0, 1, 2, 2, 3, 0]);
  const mesh = new Mesh(
    geo,
    new MeshBasicMaterial({ map: texture, side: DoubleSide }),
  );
  mesh.frustumCulled = false;
  return mesh;
}
