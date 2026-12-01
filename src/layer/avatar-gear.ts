import * as THREE from "three";
import type { AvatarLoadout } from "./avatar-loadout";

// Original geometry; #1 and #5 use the official catalogue colours:
// https://wiki.aavegotchi.com/wearables/1.svg and /wearables/5.svg.
type Piece = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
) => void;
const ink = 0x30283a,
  moss = 0x51774e,
  bark = 0x66553b,
  straw = 0xcab983;
const plum = 0x4e4066,
  snow = 0xedeff2,
  shale = 0xa8aaae;
const brass = 0xe7bb61,
  bronze = 0x955c3c,
  ocean = 0x52cdca,
  fern = 0x578165;
function hat(box: Piece) {
  box(0, 1.68, 0, 1.04, 0.12, 0.72, ink);
  box(0, 1.79, 0.018, 1.02, 0.18, 0.7, moss);
  box(0, 1.91, 0.024, 0.82, 0.11, 0.52, moss);
  box(0, 1.68, -0.418, 0.96, 0.085, 0.28, bark);
  box(0, 1.726, -0.44, 0.84, 0.028, 0.23, moss);
  // Broken patches wrap around both sides of the crown and rear band.
  for (const sign of [-1, 1]) {
    box(sign * 0.512, 1.8, 0.11, 0.018, 0.11, 0.32, bark);
    box(sign * 0.516, 1.75, -0.13, 0.018, 0.07, 0.15, straw);
    box(
      sign * 0.24,
      1.79,
      -0.338,
      0.23,
      0.09,
      0.023,
      sign === 1 ? straw : bark,
    );
    box(sign * 0.32, 1.76, 0.37, 0.24, 0.075, 0.02, sign === 1 ? bark : straw);
  }
  box(-0.14, 1.97, 0.04, 0.31, 0.018, 0.2, bark);
  box(0.16, 1.971, -0.08, 0.19, 0.02, 0.12, straw);
}
function pants(box: Piece) {
  box(0, 0.74, 0, 1.01, 0.34, 0.61, shale);
  box(0, 0.89, 0, 1.025, 0.085, 0.63, plum);
  for (const sign of [-1, 1]) {
    box(sign * 0.297, 0.566, 0, 0.404, 0.19, 0.6, snow);
    box(sign * 0.297, 0.47, 0, 0.404, 0.044, 0.605, plum);
    for (const face of [-1, 1]) {
      box(sign * 0.31, 0.731, face * 0.312, 0.24, 0.12, 0.018, snow);
      box(sign * 0.39, 0.672, face * 0.317, 0.19, 0.06, 0.02, snow);
      box(sign * 0.12, 0.805, face * 0.316, 0.16, 0.08, 0.018, plum);
      box(sign * 0.31, 0.55, face * 0.308, 0.11, 0.1, 0.017, shale);
    }
    box(sign * 0.509, 0.75, 0.08, 0.021, 0.18, 0.23, snow);
    box(sign * 0.513, 0.815, 0.02, 0.02, 0.05, 0.23, plum);
  }
}
function buckle(box: Piece) {
  box(0, 0.92, 0, 1.04, 0.145, 0.66, bronze);
  for (const side of [-1, 1]) {
    box(0, 0.92, side * 0.35, 0.315, 0.22, 0.055, ink);
    box(0, 0.92, side * 0.38, 0.273, 0.175, 0.04, brass);
    box(0, 0.92, side * 0.41, 0.155, 0.105, 0.03, ocean);
    box(-0.038, 0.947, side * 0.431, 0.047, 0.035, 0.014, 0xd7fff4);
  }
}
function bell(box: Piece) {
  // A leafy shoulder clasp supports the field bell at the ghost's left hip.
  for (let i = 0; i < 5; i++) {
    box(-0.32 + i * 0.1, 1.43 - i * 0.105, 0.3, 0.125, 0.14, 0.052, fern);
  }
  box(-0.42, 1.46, 0.02, 0.16, 0.105, 0.63, fern);
  box(-0.54, 1.445, -0.14, 0.29, 0.09, 0.15, fern);
  box(-0.67, 1.35, -0.17, 0.08, 0.17, 0.1, bronze);
  box(-0.71, 1.245, -0.185, 0.13, 0.09, 0.14, brass);
  box(-0.72, 1.165, -0.185, 0.18, 0.09, 0.19, fern);
  box(-0.73, 1.072, -0.185, 0.28, 0.13, 0.245, brass);
  box(-0.73, 0.99, -0.185, 0.365, 0.06, 0.295, bronze);
  box(-0.73, 0.93, -0.185, 0.09, 0.07, 0.1, 0xf7d879);
}
function clasp(box: Piece) {
  // The renderer's rounded torso is deeper than the voxel fallback. Shape the
  // sash around its surface, with the clasp clear of the eyes and the hat.
  for (const face of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const x = 0.37 - j * 0.13,
        depth = 0.485 - 0.38 * x * x;
      box(x, 1.1 - j * 0.064, face * depth, 0.17, 0.12, 0.065, ocean);
    }
    const x = 0.35,
      y = 1.12,
      z = face * 0.47;
    for (const edge of [-1, 1]) {
      box(x + edge * 0.14, y, z, 0.09, 0.33, 0.1, brass);
      box(x, y + edge * 0.15, z, 0.29, 0.075, 0.1, bronze);
    }
    box(x, y, z + face * 0.072, 0.12, 0.16, 0.08, 0x93f5d6);
  }
  box(0.47, 1.14, 0, 0.13, 0.12, 0.78, bronze);
  box(0.52, 1.1, 0.09, 0.22, 0.09, 0.15, brass);
  box(0.63, 1.15, 0.09, 0.09, 0.19, 0.15, 0x93f5d6);
}
const patterns = { hat, pants, buckle, bell, clasp };
type GearKey = keyof typeof patterns;
export function avatarGear(ghost: THREE.Group) {
  const meshes = new Map<
    GearKey,
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
  >();
  let shared: THREE.MeshLambertMaterial | undefined;
  function create(key: GearKey) {
    // Bake the coloured boxes into one draw call per equipped object.
    const source = new THREE.BoxGeometry();
    const indices = source.index!;
    const unit = source.getAttribute("position"),
      normals = source.getAttribute("normal");
    const positions: number[] = [],
      outNormals: number[] = [],
      colors: number[] = [];
    const tint = new THREE.Color();
    patterns[key]((x, y, z, w, h, d, color) => {
      tint.setHex(color);
      for (let j = 0; j < indices.count; j++) {
        const i = indices.getX(j);
        positions.push(
          x + unit.getX(i) * w,
          y + unit.getY(i) * h,
          z + unit.getZ(i) * d,
        );
        outNormals.push(normals.getX(i), normals.getY(i), normals.getZ(i));
        colors.push(tint.r, tint.g, tint.b);
      }
    });
    source.dispose();
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of [
      ["position", positions],
      ["normal", outNormals],
      ["color", colors],
    ] as const)
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
    geometry.computeBoundingSphere();
    shared ??= new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(geometry, shared);
    mesh.name = "regional-" + key;
    ghost.add(mesh);
    meshes.set(key, mesh);
    return mesh;
  }
  return {
    set(look: AvatarLoadout) {
      for (const key of Object.keys(patterns) as GearKey[]) {
        const visible =
          key === "hat"
            ? look.hat
            : key === "pants"
              ? look.pants
              : look.field === key;
        const mesh = meshes.get(key) ?? (visible ? create(key) : null);
        if (mesh) mesh.visible = visible;
      }
    },
    dispose() {
      for (const mesh of meshes.values()) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      meshes.clear();
      shared?.dispose();
    },
  };
}
