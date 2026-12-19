import {
  DataTexture,
  LinearMipmapLinearFilter,
  NearestFilter,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import type { XY } from "./footprints.ts";

// One local atlas for the entire district. Values multiply the linear vertex
// colour. The top three quadrants are roofs, the last holds framed windows.
// Pixel rows run from the bottom up, just like the UVs of a Three DataTexture.
export const SIZE = 1024;
export const plain: XY = [0.94, 0.94];
export type Opening =
  "house" | "ledge" | "round" | "glass" | "gate" | "loft" | "belfry" | "rose";
const shapes: Opening[] = [
  "house",
  "ledge",
  "round",
  "glass",
  "gate",
  "loft",
  "belfry",
  "rose",
];
export const panel = (name: Opening, warm: boolean, night: boolean): XY => {
  const n = shapes.indexOf(name);
  return [512 + n * 64 + 8, 512 + (warm ? 2 : night ? 1 : 0) * 96 + 8];
};
export function panelUV(
  name: Opening,
  warm: boolean,
  night: boolean,
): [XY, XY, XY, XY] {
  const [x, y] = panel(name, warm, night);
  return [
    [x / SIZE, y / SIZE],
    [(x + 48) / SIZE, y / SIZE],
    [(x + 48) / SIZE, (y + 80) / SIZE],
    [x / SIZE, (y + 80) / SIZE],
  ];
}

let atlas: Uint8Array<ArrayBuffer> | undefined;
export function atlasBytes() {
  if (atlas) return atlas;
  const bytes = new Uint8Array(SIZE * SIZE * 4).fill(255);
  // Offset clay rows, folded metal, and smaller staggered slate shingles.
  const rand = (x: number, y: number) => {
    let n = Math.imul(x + 109, 1619) ^ Math.imul(y + 47, 31337);
    n = Math.imul(n ^ (n >>> 9), 0x45d9f3b);
    return ((n ^ (n >>> 16)) & 255) / 255;
  };
  for (let i = 0; i < 3; i++)
    for (let y = 0; y < 512; y++) {
      const h = [5, 23, 4][i],
        w = [7, 12, 5][i],
        v = y % h,
        row = (y / h) | 0;
      for (let x = 0; x < 512; x++) {
        const shift = i === 1 ? x : x + (row & 1 ? w >> 1 : 0);
        const u = shift % w;
        const fleck = rand((shift / w) | 0, row);
        let k =
          i === 1
            ? u === 0
              ? 0.48
              : u === 1
                ? 1
                : v === 0
                  ? 0.7
                  : 0.84 + fleck * 0.1
            : v === 0
              ? 0.54
              : u === 0
                ? 0.68
                : v === h - 1
                  ? 0.99
                  : 0.81 + fleck * 0.16;
        if (i === 2 && v === 1 && (u === 1 || u === w - 1)) k *= 0.75;
        const off =
          4 * ((i === 2 ? 512 + y : y) * SIZE + x + (i === 1 ? 512 : 0));
        bytes[off] = Math.min(255, k * (i === 0 ? 256 : 249));
        bytes[off + 1] = Math.min(255, k * (245 + 9 * fleck));
        bytes[off + 2] = Math.min(255, k * (i === 0 ? 240 : 256));
      }
    }
  for (const name of shapes)
    for (let mode = 0; mode < 3; mode++) {
      const lit = mode === 2,
        night = mode !== 0;
      const [ox, oy] = panel(name, lit, night);
      const gold = lit ? 0xffbe5b : night ? 0x9576a7 : 0xf9cd7b;
      const frame = night ? 0x9078a7 : 0xffe6be,
        shadow = night ? 0x221936 : 0x49374e;
      const glass = lit ? 0xffb14d : night ? 0x222342 : 0x426580;
      function paint(x: number, y: number) {
        const l = Math.min(x, 47 - x),
          dy = 79 - y;
        if (name === "rose") {
          const a = (x - 23.5) / 23.5,
            b = (y - 39.5) / 39.5,
            r = Math.hypot(a, b);
          if (r > 0.93) return frame;
          if (r > 0.79 || r < 0.13) return gold;
          if (
            r > 0.69 ||
            Math.abs(Math.sin(Math.atan2(a, b) * 6)) < 0.32 ||
            Math.abs(r - 0.36) < 0.06
          )
            return shadow;
          return lit ? 0xffdd65 : r < 0.36 ? 0x56cfcc : 0x8556ba;
        }
        const arch =
          name === "round" ||
          name === "gate" ||
          name === "glass" ||
          name === "belfry";
        const curve = arch
          ? Math.round(
              (name === "glass" ? 27 : 16) * Math.pow((23.5 - l) / 23.5, 1.8),
            )
          : 0;
        const top = dy - curve;
        if (name === "glass") {
          if (top < 0) return frame;
          if (l < 3 || top < 3 || y < 3) return shadow;
          if (l < 6 || top < 6 || y < 6) return gold;
          if (l === 22 || l === 23 || y % 17 === 0 || y % 17 === 1)
            return frame;
          if ((x + y) % 11 === 0 || (x - y + 88) % 11 === 0) return shadow;
          const n =
            (Math.floor((x + y) / 11) +
              Math.floor((x - y + 88) / 11) * 2 +
              20) %
            4;
          return (
            lit
              ? [0xffac49, 0xffd25c, 0xfe8159, 0xffe281]
              : [0x353973, 0x20819d, 0x7d4987, 0x4ea0b8]
          )[n];
        }
        if (y < 4) return shadow;
        if (y < 9) return frame;
        if (name === "ledge" && y < 16)
          return y < 12 ? 0x8e5546 : x % 11 < 5 ? 0xc94874 : 0x44875b;
        if (top < 0) return name === "gate" ? 0xb98264 : frame;
        if (top < 3 || l < 3) return shadow;
        if (top < 6 || l < 6) return frame;
        if (top < 9 || l === 6 || l === 7) return shadow;
        if (name === "belfry") return y % 6 < 2 ? 0x6a5560 : shadow;
        if (name === "gate") {
          if (y > 51) return l > 21 || y === 55 ? frame : glass;
          if (l > 21 || y < 11 || y === 49) return shadow;
          if (l === 18 && y > 28 && y < 33) return gold;
          return y % 19 < 2 || l === 10 || l === 19 ? 0x5d3340 : 0x874947;
        }
        if ((l >= 22 && name !== "loft") || y === 47 || y === 48 || y === 49)
          return name === "round" ? frame : shadow;
        if (lit) return y < 24 ? 0xff8c41 : y >= 50 ? 0xffe18c : 0xffb956;
        if (night) return l < 11 ? 0x403353 : glass;
        return (x + y) % 42 < 7
          ? 0x94b9c9
          : y > 49
            ? 0x6897ad
            : y < 17
              ? 0x302a4a
              : glass;
      }
      // Dilate the frame around each sprite so mipmaps never sample its neighbour.
      for (let y = -7; y < 87; y++)
        for (let x = -7; x < 55; x++) {
          const code = paint(
            Math.min(47, Math.max(0, x)),
            Math.min(79, Math.max(0, y)),
          );
          const off = ((oy + y) * SIZE + ox + x) * 4;
          for (let c = 0; c < 3; c++) {
            const v = ((code >> (16 - c * 8)) & 255) / 255;
            bytes[off + c] = Math.round(
              255 *
                (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)),
            );
          }
        }
    }
  atlas = bytes;
  return bytes;
}
export function cityTexture() {
  const tex = new DataTexture(
    atlasBytes(),
    SIZE,
    SIZE,
    RGBAFormat,
    UnsignedByteType,
  );
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
