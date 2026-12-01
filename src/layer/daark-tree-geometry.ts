import * as THREE from "three";

export type TreePoint = [x: number, y: number, z: number, radius: number];
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2;

export function treeRandom(seed: number) {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export class TreeFacets {
  private positions: number[] = [];
  private colors: number[] = [];
  private tint = new THREE.Color();

  private face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: number, shade = 1) {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.tint.setHex(color).multiplyScalar(shade);
    for (let n = 0; n < 3; n++) this.colors.push(this.tint.r, this.tint.g, this.tint.b);
  }

  // A transported cross section lets a single fluted shaft bend over the clearing.
  // Keeping a ridge on the same face along its length makes the bark read at a distance.
  wood(path: TreePoint[], seed: number, palette: readonly number[], sides = 10, fluting = 0.16) {
    const random = treeRandom(seed);
    const centers = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const radii = Array.from({ length: sides }, (_, j) => 0.91 + random() * 0.16 + (j % 2) * fluting);
    const strip = Array.from({ length: sides }, () => palette[Math.floor(random() * palette.length)]);
    let previous: THREE.Vector3 | undefined;
    const rings = centers.map((center, i) => {
      const dir = centers[Math.min(i + 1, centers.length - 1)]
        .clone()
        .sub(centers[Math.max(0, i - 1)])
        .normalize();
      let u = previous?.clone().addScaledVector(dir, -previous.dot(dir));
      if (!u || u.lengthSq() < 0.04) u = dir.clone().cross(Math.abs(dir.dot(Z)) < 0.94 ? Z : Y);
      u.normalize();
      previous = u;
      const v = dir.clone().cross(u).normalize();
      return radii.map((r, j) => {
        const angle = (TAU * j) / sides + i * 0.043;
        return center
          .clone()
          .addScaledVector(u, Math.cos(angle) * r * path[i][3])
          .addScaledVector(v, Math.sin(angle) * r * path[i][3]);
      });
    });
    for (let i = 1; i < rings.length; i++)
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides,
          a = rings[i - 1],
          b = rings[i];
        this.face(a[j], a[k], b[j], strip[j]);
        this.face(a[k], b[k], b[j], strip[j], 0.95);
      }
    const end = rings.length - 1;
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      this.face(centers[end], rings[end][j], rings[end][k], strip[j]);
      this.face(centers[0], rings[0][k], rings[0][j], strip[j], 0.85);
    }
  }

  // The crown is built from overlapping scalloped shelves. A rigid dark lip
  // under every tier remains visible in the grove even when the sky is bright.
  crown(x: number, y: number, z: number, rx: number, ry: number, rz: number, seed: number, palette: readonly number[]) {
    const random = treeRandom(seed),
      n = 10 + Math.floor(random() * 3),
      phase = random() * TAU;
    const edges = Array.from({ length: n }, () => 0.8 + random() * 0.36);
    const levels = [
      [-0.47, 0.4],
      [-0.34, 0.83],
      [-0.08, 1],
      [0.22, 0.95],
      [0.48, 0.72],
      [0.61, 0.34],
    ];
    const rings = levels.map(([h, rad], i) =>
      edges.map((edge, j) => {
        const a = phase - (TAU * j) / n + (i % 2) * 0.04;
        return new THREE.Vector3(
          x + Math.cos(a) * rx * edge * rad + rx * h * 0.11,
          y + ry * (h + (random() - 0.5) * 0.085),
          z + Math.sin(a) * rz * edge * rad,
        );
      }),
    );
    for (let i = 1; i < rings.length; i++)
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n,
          color = palette[i - 1],
          shade = 0.9 + random() * 0.15;
        this.face(rings[i - 1][j], rings[i - 1][k], rings[i][j], color, shade);
        this.face(rings[i - 1][k], rings[i][k], rings[i][j], color, shade * 0.96);
      }
    for (let j = 0; j < n; j++) {
      this.face(new THREE.Vector3(x, y + ry * 0.65, z), rings[5][j], rings[5][(j + 1) % n], palette[4]);
      this.face(new THREE.Vector3(x, y - ry * 0.5, z), rings[0][(j + 1) % n], rings[0][j], palette[0]);
    }
  }

  // A folded blade has a pointed tip and visibly different lit faces from either side.
  blade(x: number, y: number, z: number, angle: number, reach: number, drop: number, width: number, color: number) {
    const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)),
      side = new THREE.Vector3(-dir.z, 0, dir.x);
    const a = new THREE.Vector3(x, y, z),
      middle = a.clone().addScaledVector(dir, reach * 0.54);
    middle.y -= drop * 0.46;
    const left = middle.clone().addScaledVector(side, width),
      right = middle.clone().addScaledVector(side, -width);
    const keel = middle.clone();
    keel.y += width * 0.72;
    const tip = a.clone().addScaledVector(dir, reach);
    tip.y -= drop;
    for (const [u, v, w, k] of [
      [a, keel, left, 1],
      [a, right, keel, 0.8],
      [keel, tip, left, 1],
      [keel, right, tip, 0.8],
    ] as const) {
      this.face(u, v, w, color, k);
      this.face(w, v, u, color, k * 0.89);
    }
  }

  block(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const vertices = Array.from(
      { length: 8 },
      (_, i) => new THREE.Vector3(x + (i & 1 ? w : -w) / 2, y + (i & 2 ? h : -h) / 2, z + (i & 4 ? d : -d) / 2),
    );
    for (const [a, b, c, e] of [
      [4, 5, 6, 7],
      [1, 0, 3, 2],
      [0, 4, 2, 6],
      [5, 1, 7, 3],
      [6, 7, 2, 3],
      [0, 1, 4, 5],
    ]) {
      this.face(vertices[a], vertices[b], vertices[c], color);
      this.face(vertices[b], vertices[e], vertices[c], color);
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
