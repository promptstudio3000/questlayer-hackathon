import * as THREE from "three";
import {
  readOrder,
  researchMarker,
  researchMission,
  spanSite,
  type Study,
} from "../../server/layer/northern-fieldwork.mjs";

type Part = [number, number, number, number, number, number, number, number?];
type Draw = (
  root: THREE.Object3D,
  id: string,
  parts: Part[],
) => THREE.InstancedMesh;
type State = {
  complete?: boolean;
  step?: number;
  setting?: number;
  carrying?: boolean;
};
const dark = 0x483e52,
  oak = 0x896b58,
  linen = 0xf5e6be,
  brass = 0xc69865,
  mint = 0x87d9bb;
const slate = 0x796c80,
  iron = 0x605b69,
  umber = 0x70594f;
function shape(s: Study) {
  const out: Part[] = [];
  const b = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    tilt = 0,
  ) => out.push([x, y, z, w, h, d, c, tilt]);
  const tower = (x: number, z: number, h: number, col = s.stone) => {
    for (let i = 0; i < 3; i++)
      b(
        x,
        (h * (i + 0.5)) / 3,
        z,
        1.75 - i * 0.27,
        h / 3 + 0.04,
        1.6 - i * 0.22,
        col,
      );
    b(x, h + 0.1, z, 1.13, 0.2, 1.12, s.accent);
  };
  const shrub = (x: number, z: number, h: number, c = s.stone) => {
    b(x, h * 0.35, z, 0.35, h * 0.7, 0.35, oak);
    for (const side of [-1, 1]) {
      b(x + side * 0.28, h * 0.61, z, 0.24, h * 0.42, 0.24, c, -side * 0.51);
      b(x + side * 0.43, h * 0.88, z, 0.62, 0.41, 0.65, c);
    }
    b(x, h, z, 0.7, 0.54, 0.66, c);
    b(x + 0.12, h + 0.32, z, 0.39, 0.2, 0.38, s.accent);
  };
  const hoop = (x: number, z: number, y: number, r: number) => {
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * i) / 6;
      b(
        x + r * Math.cos(a),
        y + r * Math.sin(a),
        z,
        0.53,
        r * 0.55,
        0.55,
        s.stone,
        a - Math.PI * 0.5,
      );
    }
  };
  const shelter = () => {
    for (const dx of [-2, 2]) {
      b(dx, 1.65, 0, 0.25, 3.3, 0.26, oak);
      b(dx, 2.88, 0, 0.36, 0.28, 0.36, brass);
    }
    for (let i = 0; i < 9; i++)
      b(
        (i - 4) * 0.49,
        3.33 - (0.3 * Math.abs(i - 4)) / 4,
        -0.3,
        0.5,
        0.17,
        2.9,
        i % 3 === 0 ? s.accent : s.stone,
      );
  };
  switch (s.form) {
    case "coral":
      for (let i = 0; i < 5; i++) {
        shrub(i - 2, (i % 2) * 0.6, 1.4 + (i % 3) * 0.5);
        b(i - 2, 0.15, 0.3, 0.88, 0.28, 1.7, oak);
      }
      break;
    case "wreck":
      for (let i = -3; i <= 3; i++) {
        const h = 0.48 + Math.abs(i) * 0.22;
        b(i, h * 0.5, 0, 1.01, h, 0.63, oak);
        for (const k of [-1, 1])
          b(i, h + 0.55, k * 0.54, 0.24, 1.15, 0.28, s.stone, k * 0.32);
      }
      break;
    case "still":
      b(0, 0.4, 0, 2.7, 0.8, 1.7, s.stone);
      for (let i = -2; i <= 2; i++)
        b(
          i * 0.53,
          1.3 + (2 - Math.abs(i)) * 0.21,
          0,
          0.57,
          0.36,
          1.63,
          s.accent,
        );
      b(1.65, 0.76, 0, 0.3, 0.86, 0.39, brass);
      break;
    case "pyramid":
      for (let i = 0; i < 5; i++)
        b(
          0,
          0.42 + i * 0.76,
          0,
          4.4 - i * 0.76,
          0.84,
          3.7 - i * 0.64,
          i === 4 ? s.accent : s.stone,
        );
      break;
    case "mill":
      hoop(0, 0, 2, 1.65);
      for (let i = 0; i < 4; i++)
        b(0, 2, 0, 0.2, 3.3, 0.25, oak, (i * Math.PI) / 4);
      b(0, 2, 0.25, 0.5, 0.52, 0.6, brass);
      break;
    case "pipes":
      for (let i = -2; i <= 2; i++) {
        const h = 2 + (i + 2) * 0.56;
        b(i * 0.68, h / 2, 0, 0.47, h, 0.47, s.stone);
        b(i * 0.68, h - 0.12, 0, 0.64, 0.26, 0.66, s.accent);
        b(i * 0.68, h + 0.026, 0, 0.29, 0.041, 0.3, dark);
      }
      break;
    case "shelter":
      shelter();
      b(0, 0.45, -0.57, 3.6, 0.8, 0.27, s.stone);
      break;
    case "observatory":
      tower(0, 0, 2.5);
      b(0.29, 3.32, 0.12, 2.7, 0.65, 0.65, s.stone, 0.56);
      b(1.4, 3.98, 0.12, 0.39, 0.93, 0.92, brass, 0.56);
      b(0.95, 4.64, 0.14, 0.18, 0.32, 0.16, s.accent);
      break;
    case "cairn":
      for (let i = 0; i < 5; i++)
        b(
          Math.sin(i) * 0.3,
          i * 0.64 + 0.35,
          0,
          3 - i * 0.46,
          0.7,
          2.7 - i * 0.43,
          s.stone,
        );
      b(0.1, 3.85, 0, 0.12, 1.6, 0.13, oak);
      b(0.67, 4.42, 0, 1.1, 0.51, 0.12, s.accent);
      break;
    case "stalactite":
      for (const dx of [-2.3, 2.3]) tower(dx, 0, 3.9);
      b(0, 4.03, 0, 4.5, 0.87, 1.89, s.stone);
      for (const dx of [-1.3, -0.25, 0.64, 1.42]) {
        const h = dx === -0.25 ? 1.8 : 1;
        b(dx, 3.7 - h / 2, 0.3, 0.35, h, 0.39, s.accent);
      }
      break;
    case "mushroom":
      for (const [x, z, h] of [
        [-1.6, 0, 2.2],
        [0, -0.5, 3.6],
        [1.5, 0.3, 1.72],
      ]) {
        b(x, h * 0.45, z, 0.42, h * 0.9, 0.38, linen);
        b(x, h, z, 1.98, 0.51, 1.65, s.stone);
        b(x, h + 0.35, z, 1.24, 0.29, 1.02, s.stone);
        b(x + 0.41, h + 0.35, z + 0.61, 0.24, 0.1, 0.25, s.accent);
      }
      break;
    case "harvester":
      hoop(-0.6, 0, 1.5, 1.14);
      b(0.5, 1.8, 0, 2.72, 0.63, 1.05, s.stone);
      for (let i = 0; i < 6; i++)
        b(0.1 + i * 0.38, 1.06, 0.9, 0.12, 1.08, 0.24, brass);
      tower(1.35, -0.6, 2.9);
      break;
    case "bloom":
      for (const [x, z, h] of [
        [-1.45, 0.4, 2.2],
        [0.15, -0.4, 3.5],
        [1.77, 0.3, 1.7],
      ]) {
        b(x, h * 0.42, z, 0.25, h * 0.84, 0.31, 0x657c69);
        for (let i = -1; i <= 1; i++)
          b(
            x + i * 0.37,
            h + Math.abs(i) * 0.27,
            z,
            0.46,
            0.7,
            0.66,
            s.stone,
            -i * 0.35,
          );
        b(x, h + 0.42, z + 0.1, 0.3, 0.4, 0.36, s.accent);
      }
      break;
    case "grass":
      for (let i = -3; i <= 3; i++) {
        const h = 1.3 + ((i + 3) % 3) * 0.65;
        b(i * 0.55, h / 2, 0, 0.15, h, 0.17, s.stone, -0.13);
        b(i * 0.55 + 0.25, h, 0, 0.46, 0.75, 0.28, s.accent, -0.4);
      }
      b(1.4, 3.32, 0, 1.06, 1.06, 0.16, s.stone, Math.PI / 4);
      break;
    case "buoy":
      for (let i = 0; i < 5; i++)
        b(
          0,
          0.54 + i * 0.53,
          0,
          i === 0 ? 2.18 : 0.7,
          0.55,
          i === 0 ? 2.02 : 0.7,
          i % 2 === 0 ? s.stone : linen,
        );
      b(0, 3.17, 0, 0.95, 0.52, 0.92, s.accent);
      b(0, 3.7, 0, 1.18, 0.19, 1.18, dark);
      break;
    case "ribs":
      for (let i = -2; i <= 2; i++)
        for (const side of [-1, 1]) {
          b(i * 0.75, 0.93, side * 0.84, 0.34, 1.9, 0.38, s.stone);
          b(i * 0.75, 2.02, side * 0.57, 0.35, 0.4, 0.85, s.stone);
        }
      b(0, 0.22, 0, 4, 0.46, 0.48, brass);
      break;
    case "vent":
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 1.3,
          h = 1.4 + i * 0.63;
        b(x, h / 2, 0, 0.85, h, 0.93, s.stone);
        b(x, h + 0.1, 0, 1.11, 0.25, 1.14, iron);
        b(x, h + 0.25, 0, 0.52, 0.1, 0.52, s.accent);
      }
      break;
    case "obsidian":
      for (let i = -2; i <= 2; i++) {
        const h = (3 - Math.abs(i)) * 0.91 + 0.55;
        b(i * 0.6, h / 2, 0, 0.61, h, 0.8, s.stone, -i * 0.14);
        b(i * 0.6, h - 0.11, 0, 0.43, 0.29, 0.7, s.accent, -i * 0.14);
      }
      break;
    case "arch":
      for (let side of [-1, 1])
        for (let j = 0; j < 4; j++)
          b(
            side * (2.1 - j * 0.38),
            0.62 + j * 0.86,
            0,
            1.24,
            0.96,
            1.43,
            s.stone,
          );
      b(0, 3.98, 0, 1.65, 0.63, 1.49, s.accent);
      break;
    case "beacon":
      tower(0, 0, 3.2);
      b(0, 3.85, 0, 0.77, 1.18, 0.77, s.accent);
      for (let i of [-1, 1]) b(i * 0.52, 3.85, 0, 0.13, 1.4, 0.73, oak);
      b(0, 4.56, 0, 1.61, 0.28, 1.5, dark);
      break;
  }
  return out;
}
export function buildNorthernStation(
  root: THREE.Group,
  id: string,
  draw: Draw,
) {
  const s = researchMission(id)!;
  const marker = researchMarker(id)!;
  const still: Part[] = [],
    live: Part[] = [];
  const group = () => {
    const g = new THREE.Group();
    root.add(g);
    return g;
  };
  const moving = group(),
    result = group();
  let silhouette: THREE.Group | undefined;
  const add = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    r = 0,
  ) => still.push([x, y, z, w, h, d, c, r]);
  if (marker >= 0) {
    add(0, 0.13, 0, 1.6, 0.26, 1.6, s.stone);
    add(0, 0.32, 0, 1.38, 0.14, 1.38, brass);
    if (s.task === "sequence") {
      const n = readOrder(s, marker),
        h = 1.3 + n * 0.48;
      add(0, h / 2 + 0.35, 0, 0.59, h, 0.62, s.stone);
      for (let j = 0; j < n; j++)
        add(0, 0.86 + j * 0.44, 0, 0.84, 0.15, 0.83, linen);
      add(0, h + 0.44, 0, 0.94, 0.27, 0.91, s.accent);
    } else
      for (let i = -1; i <= 1; i++) {
        const h = 1.03 + (1 - Math.abs(i)) * 0.54;
        add(i * 0.32, h * 0.5 + 0.33, 0, 0.29, h, 0.35, s.stone, i * -0.16);
        add(
          i * 0.32,
          h + 0.4,
          0,
          0.39,
          0.29,
          0.48,
          marker === s.answer ? linen : umber,
        );
      }
    live.push([0, 0.45, 0.76, 0.52, 0.11, 0.24, mint]);
  } else {
    const distant = group();
    silhouette = distant;
    distant.position.set(-4.7, 0, -9);
    draw(distant, id, shape(s));
    // The restoration reaches the landscape as well as the scale model at the desk.
    const x = -4.7,
      z = -9,
      effect: Part[] = [];
    const glow = (dx: number, y: number, dz: number, w = 0.38) =>
      effect.push([x + dx, y, z + dz, w, w, w, s.accent]);
    if (
      s.form === "coral" ||
      s.form === "mushroom" ||
      s.form === "grass" ||
      s.form === "obsidian"
    ) {
      for (let i = -2; i <= 2; i++) {
        const h = 1.4 + (2 - Math.abs(i)) * 0.32;
        effect.push([
          x + i * 0.62,
          h * 0.5,
          z + 1.2,
          0.23,
          h,
          0.24,
          s.accent,
          i * 0.18,
        ]);
        glow(i * 0.62, h + 0.12, 1.2, 0.46);
      }
      if (s.form === "grass")
        effect.push([x + 1.7, 4.12, z, 1.2, 1.2, 0.19, s.accent, Math.PI / 4]);
    } else if (s.task === "sequence") {
      for (let i = -1; i <= 1; i++) {
        const y =
          s.form === "observatory"
            ? 4.2
            : s.form === "stalactite"
              ? 2.65
              : s.form === "pipes"
                ? 2.75 + (i + 1) * 0.57
                : 2;
        glow(i * 1.19, y + 0.19 * (i % 2), 0.54, 0.44);
        if (s.form === "bloom")
          effect.push([
            x + i * 1.19,
            y,
            z + 0.54,
            0.88,
            0.23,
            0.6,
            linen,
            i * 0.37,
          ]);
      }
    } else if (s.task === "channel") {
      for (let i = 0; i < 6; i++) {
        effect.push([
          x + 1.4 + i * 0.28,
          0.16,
          z + 1.35 + i * 0.2,
          0.61,
          0.18,
          0.48,
          s.accent,
        ]);
        if (s.form === "harvester" || s.form === "mill")
          effect.push([
            x + 1.4 + i * 0.28,
            0.55,
            z + 1.65 + i * 0.2,
            0.12,
            0.78,
            0.13,
            0x91bb79,
            -0.17,
          ]);
      }
      if (s.form === "still")
        effect.push([x + 1.66, 0.49, z, 0.76, 0.51, 0.74, s.accent]);
    } else if (s.task === "weight") {
      glow(
        0,
        s.form === "buoy" ? 3.4 : s.form === "beacon" ? 4.02 : 3.9,
        0,
        0.61,
      );
    }
    if (effect.length) live.push(...effect);

    // The worktop is two blocks behind the pedestrian line. All markings face the approach.
    for (const x of [-1.28, 1.28])
      for (const z of [-3.74, -2.36]) add(x, 0.58, z, 0.23, 1.16, 0.23, oak);
    add(0, 1.16, -3.05, 3.15, 0.22, 2.0, s.stone);
    add(0, 1.29, -2.17, 2.99, 0.11, 0.15, brass);
    if (s.task === "channel") {
      for (let i = 0; i < 3; i++) {
        const x = i - 1;
        add(x, 1.35, -3.25, 0.73, 0.14, 1.04, i === s.answer ? s.accent : dark);
        for (const side of [-1, 1])
          add(x + side * 0.36, 1.47, -3.2, 0.1, 0.27, 1.14, brass);
        if (i === s.answer)
          for (let k = 0; k < 3; k++)
            add(
              x + (k % 2) * 0.1,
              1.446,
              -3.65 + k * 0.33,
              0.34,
              0.055,
              0.12,
              linen,
            );
      }
      draw(moving, id, [
        [0, 1.7, -2.4, 0.17, 0.17, 0.9, linen],
        [0, 1.7, -2.72, 0.43, 0.18, 0.2, s.accent],
      ]);
      live.push([0, 1.39, -2.36, 2.67, 0.1, 0.23, mint]);
    } else if (s.task === "weight") {
      add(-0.76, 2.1, -3.07, 0.83, 1.61, 0.83, dark);
      for (let i = 0; i < s.answer; i++)
        add(-0.76, 1.54 + i * 0.39, -3.07, 0.97, 0.17, 0.97, linen);
      add(1.04, 1.41, -3, 0.89, 0.29, 0.89, brass);
      for (let i = 0; i < 3; i++)
        draw(moving, id, [
          [1.04, 1.68 + i * 0.29, -3, 0.69, 0.25, 0.69, s.accent],
        ]).visible = false;
      live.push(
        [1.06, 3.08, -3.05, 0.57, 0.71, 0.57, s.accent],
        [1.06, 3.5, -3.05, 0.8, 0.2, 0.8, dark],
      );
    } else if (s.task === "span") {
      const n = s.answer + 1;
      for (const side of [-1, 1])
        add(side * (n * 0.31 + 0.26), 1.48, -2.67, 0.24, 0.38, 0.97, iron);
      for (let i = 0; i < n; i++)
        add((i - (n - 1) / 2) * 0.49, 1.34, -2.38, 0.16, 0.08, 0.39, linen);
      const { dx, dz, length: len } = spanSite(s);
      for (const side of [-1, 1]) {
        add(dx + side * (len / 2 + 0.33), 0.39, dz, 1, 0.78, 2.2, s.stone);
        add(dx + side * (len / 2 + 0.33), 0.84, dz, 0.79, 0.13, 2.05, brass);
      }
      for (let i = 0; i < Math.ceil(len / 0.4); i++)
        live.push([
          dx - len / 2 + i * 0.4,
          0.78,
          dz,
          0.385,
          0.22,
          1.65,
          i % 2 ? oak : umber,
        ]);
    } else if (s.task === "sample") {
      add(0, 1.4, -2.85, 1.25, 0.23, 0.9, dark);
      add(-0.95, 1.38, -2.74, 0.49, 0.15, 0.73, linen);
      add(0.91, 1.46, -2.88, 0.36, 0.32, 0.46, brass);
      for (let i = 0; i < 5; i++)
        live.push([
          -0.39 + i * 0.2,
          1.7 + (i % 2) * 0.16,
          -2.82,
          0.18,
          0.59 + (i % 2) * 0.19,
          0.2,
          i % 2 ? linen : s.accent,
        ]);
    } else {
      for (let i = 0; i < 3; i++) {
        add((i - 1) * 0.75, 1.43, -2.9, 0.54, 0.25, 0.6, dark);
        live.push([(i - 1) * 0.75, 1.7, -2.9, 0.26, 0.36, 0.3, s.accent]);
      }
    }
  }
  if (still.length) draw(root, id, still);
  if (live.length) draw(result, id, live);
  result.visible = false;
  return (state: State | undefined) => {
    const done = !!state?.complete,
      progress = state?.step ?? 0,
      setting = state?.setting ?? 0;
    if (silhouette && s.task === "weight") {
      silhouette.rotation.z = done ? 0 : 0.095;
      if (s.form === "pyramid") silhouette.position.y = done ? 0 : 0.42;
    }
    result.visible =
      marker < 0
        ? done
        : s.task === "sequence"
          ? done || readOrder(s, marker) <= progress
          : (done || !!state?.carrying) && marker === s.answer;
    if (marker < 0 && s.task === "channel") moving.position.x = setting - 1;
    if (marker < 0 && s.task === "weight")
      moving.children.forEach((child, index) => {
        child.visible = index < setting;
      });
  };
}
