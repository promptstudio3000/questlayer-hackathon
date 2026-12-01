import * as THREE from "three";
import { TreeFacets, treeRandom, type TreePoint } from "./daark-tree-geometry";
import { atlasRegions } from "../../server/layer/gotchiverse-world.mjs";

const region = atlasRegions.find((r) => r.id === "tree-of-fud")!;
export const FUD_TREE = Object.freeze({ x: region.x + 0.5, z: region.z + 0.5, y: 15, sight: 3300 });
const yaw = 0.585,
  cs = Math.cos(yaw),
  sn = Math.sin(yaw),
  tau = Math.PI * 2;
const bark = [0x3f3347, 0x574050, 0x684954, 0x7b5962, 0x4a3b51, 0x8f696b];
const worn = [0x614351, 0x8b6267, 0xab8180, 0x795661, 0x946c6d];
const tendril = [0x405747, 0x5b6850, 0x758364];
const leaf = [
  [0x344d5b, 0x3d5968, 0x496a7b, 0x597789, 0x789598],
  [0x384b62, 0x475970, 0x526d83, 0x687e9b, 0x8197a8],
  [0x47435f, 0x57536f, 0x6a6287, 0x817495, 0x9d8ca9],
  [0x425966, 0x4e6a76, 0x638190, 0x779496, 0x92afa5],
  [0x49445c, 0x56506c, 0x706583, 0x897595, 0xa693a7],
] as const;
type Limb = { a: TreePoint; b: TreePoint; radius: number };
type StateRow = { id: string; complete?: boolean };

function mistMaterial(scene: THREE.Scene, emissive = false) {
  const haze = { value: 0 },
    tint = { value: scene.fog instanceof THREE.Fog ? scene.fog.color : new THREE.Color(0x9da2bb) };
  const mat = emissive
    ? new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
    : new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.treeMist = haze;
    shader.uniforms.treeSky = tint;
    const tintUnderLeaves = emissive ? "" : "outgoingLight += diffuseColor.rgb * 0.27;\n";
    shader.fragmentShader =
      "uniform float treeMist;\nuniform vec3 treeSky;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        tintUnderLeaves + "outgoingLight = mix(outgoingLight, treeSky, treeMist);\n#include <opaque_fragment>",
      );
  };
  return { mat, haze };
}

export function createDaarkTree(scene: THREE.Scene, ground: (x: number, z: number) => number) {
  const root = new THREE.Group();
  root.name = "Tree of FUD";
  root.position.set(FUD_TREE.x, FUD_TREE.y, FUD_TREE.z);
  root.rotation.y = yaw;
  scene.add(root);
  const body = new TreeFacets(),
    crown = new TreeFacets(),
    close = new TreeFacets(),
    grove = new TreeFacets(),
    lamps = new TreeFacets(),
    fruit = new TreeFacets();
  const solids: Limb[] = [];
  const rng = treeRandom(42771);
  function path(
    points: TreePoint[],
    seed: number,
    tints: readonly number[] = bark,
    sides = 12,
    solid = true,
    part = body,
  ) {
    part.wood(points, seed, tints, sides);
    if (solid)
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          radius = Math.max(a[3], b[3]) * 1.08;
        if (Math.min(a[1], b[1]) - radius < 48) solids.push({ a, b, radius });
      }
  }
  function floor(u: number, v: number) {
    return ground(FUD_TREE.x + cs * u + sn * v, FUD_TREE.z - sn * u + cs * v) - FUD_TREE.y;
  }
  // Two separate buttresses make an actual pedestrian hollow. From the road
  // they frame the open sky a second time between the upper forks.
  path(
    [
      [-10, -2, -1, 9.2],
      [-10, 9, -1, 7.7],
      [-9, 21, -1, 6.7],
      [-10, 31, -0.5, 6.7],
      [-6.2, 42, -1, 8.6],
      [-1, 50, -1, 9],
      [1, 59, 0, 8],
    ],
    2,
  );
  path(
    [
      [10, -2.5, 1, 9.3],
      [10.5, 9, 1.8, 7.6],
      [9.3, 19, 2.4, 6.4],
      [9, 29, 2, 6.1],
      [5, 39, 1.4, 7.6],
      [-2, 47, 1, 8.2],
      [-3, 59, 0.4, 8.3],
    ],
    5,
  );
  path(
    [
      [-3, 45, -1, 9.8],
      [-9, 61, 1.9, 9],
      [-8, 72, 2.2, 8],
      [-19, 86, 0, 7],
      [-24, 104, -1.5, 5.1],
      [-39, 123, -0.4, 4],
      [-46, 143, -1, 2.8],
      [-51, 154, -2, 0.8],
    ],
    22,
  );
  path(
    [
      [0, 49, 1, 8.3],
      [10, 62, -1, 7.7],
      [14, 79, -4, 6.1],
      [23, 88, -7, 6.5],
      [28, 105, -8, 5],
      [41, 124, -7, 4.2],
      [40, 137, -5.7, 2.8],
      [45, 148, -3, 1.5],
    ],
    37,
    worn,
  );
  path(
    [
      [-7, 73, 0, 7.1],
      [-21, 81, 7, 5.6],
      [-39, 86, 12, 5],
      [-50, 96, 16, 3.7],
      [-63, 102, 13, 2.55],
      [-69, 110, 11, 0.65],
    ],
    104,
  );
  path(
    [
      [10, 63, -1, 7],
      [26, 66, 5, 5.8],
      [40, 75, 9, 5.0],
      [55, 85, 8, 3.4],
      [64, 84, 10, 2.2],
      [72, 91, 14, 1.35],
    ],
    214,
  );
  path(
    [
      [-1, 56, -3, 7],
      [0, 70, -11, 6],
      [4, 86, -21, 4.8],
      [-4, 103, -33, 3.6],
      [-4, 119, -37, 1.7],
    ],
    163,
  );
  path(
    [
      [-10, 63, 4, 5.4],
      [-16, 67, 16, 4.4],
      [-20, 75, 24, 3.9],
      [-28, 83, 32, 2.8],
      [-23, 93, 36, 0.9],
    ],
    128,
  );
  path(
    [
      [13, 77, -2, 5.3],
      [14, 87, 9, 4.2],
      [23, 98, 17, 3.3],
      [27, 109, 25, 2.2],
      [35, 119, 32, 1],
    ],
    282,
  );
  // A living branch leans over the moth clearing. Players can watch it bloom at
  // their own eye level, while still seeing the open trail and cocoon hooks underneath.
  path(
    [
      [7, 44, 6, 4.1],
      [14, 36, 17, 3.7],
      [21.5, 28, 32, 3.15],
      [25, 20, 45, 2.25],
      [30, 14, 52, 1.7],
      [35, 12, 59, 1.1],
      [40, 13, 64, 0.27],
    ],
    287,
    worn,
    10,
  );
  path(
    [
      [21.5, 28, 32, 2.8],
      [16, 23, 46, 1.9],
      [15, 17, 52, 1.35],
      [11.5, 13, 57, 0.62],
    ],
    288,
    bark,
    9,
  );
  path(
    [
      [30, 14, 52, 1.6],
      [28, 11.5, 57, 1.05],
      [25, 9.2, 60, 0.47],
    ],
    289,
    worn,
    8,
  );
  for (const [i, [u, y, v, r]] of [
    [40, 14, 64, 3.0],
    [13, 15, 55, 4.0],
    [24, 11, 59, 2.25],
    [36, 13, 61, 3.0],
  ].entries()) {
    close.crown(u, y, v, r * 1.3, r * 0.86, r, 297 + i, leaf[i % leaf.length]);
  }
  for (const [i, [u, y, v, len]] of [
    [35, 12, 59, 8.7],
    [25, 9.2, 60, 5.3],
    [15, 17, 52, 11.8],
    [40, 13, 64, 9.1],
  ].entries()) {
    const x = u + 0.85,
      z = v + 0.52,
      base = y - len;
    close.wood(
      [
        [u, y, v, 0.2],
        [u + 0.38, y - len * 0.53, v - 0.36, 0.15],
        [x, base, z, 0.08],
      ],
      301 + i,
      tendril,
      6,
    );
    lamps.crown(x, base - 0.1, z, 0.22, 0.69, 0.24, 306 + i, [0x42695e, 0x548877, 0x6c9d86, 0x8cb09a, 0x9bbba3]);
    // Petals flank a hanging amber seed. Each string is rooted in a real twig.
    for (let j = 0; j < 5; j++) {
      const a = (tau * j) / 5 + i * 0.7;
      fruit.blade(x, base + 0.36, z, a, 0.92, 0.47, 0.24, j % 2 ? 0xf4ecbc : 0xddeaca);
      fruit.blade(x, base + 0.25, z, a + 0.4, 0.58, -0.56, 0.18, 0xf4f2d1);
      const px = x + Math.cos(a) * 0.31,
        pz = z + Math.sin(a) * 0.31;
      fruit.crown(
        px,
        base - 0.35 - (j % 2) * 0.39,
        pz,
        0.28,
        0.94,
        0.31,
        322 + i * 6 + j,
        [0xc68243, 0xe8ad47, 0xffcc6e, 0xffdc86, 0xffebaf],
      );
    }
  }
  const boughs: TreePoint[][] = [
    [
      [-23, 98, 0, 5],
      [-31, 109, -12, 3.5],
      [-45, 113, -16, 2.5],
      [-54, 121, -15, 0.7],
    ],
    [
      [-36, 120, -1, 3.8],
      [-29, 130, 5, 2.7],
      [-28, 141, 8, 1.4],
      [-32, 147, 11, 0.55],
    ],
    [
      [-47, 141, -2, 3],
      [-57, 145, -9, 2.2],
      [-62, 148, -11, 0.5],
    ],
    [
      [-20, 82, 6, 4.8],
      [-37, 84, 23, 3.4],
      [-40, 96, 32, 2.2],
      [-45, 101, 33, 0.7],
    ],
    [
      [-41, 88, 13, 3.9],
      [-55, 89, 19, 3.1],
      [-67, 96, 24, 1.1],
    ],
    [
      [21, 88, -7, 4.5],
      [34, 95, -19, 3.3],
      [42, 109, -25, 1.5],
    ],
    [
      [40, 125, -7, 3.7],
      [52, 128, -4, 2.65],
      [61, 135, 2, 1.05],
    ],
    [
      [41, 124, -6, 3],
      [31, 133, 3, 2.7],
      [27, 139, 4, 0.6],
    ],
    [
      [40, 74, 8, 4.2],
      [46, 78, 19, 3.3],
      [57, 85, 25, 1.4],
    ],
    [
      [0, 82, -19, 4.7],
      [-14, 91, -23, 3.4],
      [-23, 107, -32, 1.9],
    ],
    [
      [22, 97, 17, 3],
      [14, 103, 30, 2.2],
      [15, 112, 37, 0.8],
    ],
  ];
  for (const [i, b] of boughs.entries()) path(b, 310 + i, bark, 9);
  // Shallow bark ribbons meet at the arch and wrap into the fork. Alternating
  // silver and plum strips catch the sun without a flat painted billboard.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const x = side * (10 + (j - 2) * 1.6),
        v = 3.5 + Math.sin(j * 0.8) * 2.0;
      path(
        [
          [x, -0.6, v, 1.18],
          [x + side * 1.0, 7.5, v + 1.8, 0.99],
          [x - side * 1.35, 17, v + 0.5, 0.76],
          [x - side * 1.5, 28, v + 0.85, 0.64],
          [x - side * 4.45, 37, v + 0.3, 0.54],
          [x - side * 8.0, 44.8, v + 0.15, 0.2],
        ],
        430 + j + 11 * side,
        worn,
        7,
        false,
        close,
      );
    }
  }
  // Silver-edged brackets follow the fluting at Gotchi eye level.
  for (const [i, [u, y, v, r]] of [
    [-12, 4.3, 6.5, 1.6],
    [-11.3, 5.6, 6.8, 0.9],
    [14, 8.2, 6.9, 2.0],
    [14.3, 9.7, 6.4, 1.32],
    [13, 11.2, 5.7, 0.92],
    [-8.2, 13, 6.5, 1.42],
  ].entries()) {
    close.crown(u, y, v, r, r * 0.51, r * 0.85, 469 + i, [0x404751, 0x79756e, 0xc3af8a, 0x908c71, 0x78927d]);
  }
  // Tapered, ridged roots spare the chime meadow east of the bole.
  for (let i = 0; i < 19; i++) {
    const a = (i * tau) / 19 + 0.12,
      dx = Math.cos(a),
      dz = Math.sin(a),
      worldX = cs * dx + sn * dz;
    const len = worldX > 0.32 ? 6 + 4 * rng() : 24 + 18 * rng(),
      turn = (rng() - 0.5) * 9;
    const baseU = dx > 0 ? 9 : -9,
      baseV = dz * 1.4;
    const radii = [5.3, 3.8, 2.65, 1.45, 0.28];
    const points: TreePoint[] = [0, 0.23, 0.49, 0.76, 1].map((t, k) => {
      const u = baseU + dx * t * len - dz * Math.sin(t * Math.PI) * turn,
        v = baseV + dz * t * len + dx * Math.sin(t * Math.PI) * turn;
      return [
        u,
        floor(u, v) + (k === 0 ? 5 : k === 1 ? 1.75 : k === 2 ? 0.8 : k === 3 ? 0.33 : -0.23),
        v,
        radii[k] * (0.77 + rng() * 0.22),
      ];
    });
    path(points, 500 + i, i % 4 === 0 ? worn : bark, 8, true);
    if (i % 3 === 1 && worldX < 0.25) {
      const [x, y, z, r] = points[2],
        ex = x + dx * 9 - dz * 5,
        ez = z + dz * 9 + dx * 5;
      path(
        [
          [x, y, z, r * 0.73],
          [x + dx * 4 - dz * 2, y - 0.25, z + dz * 4 + dx * 2, r * 0.49],
          [ex, floor(ex, ez) - 0.2, ez, 0.19],
        ],
        551 + i,
        bark,
        7,
      );
    }
  }
  const tiers = [
    // western spire and broad crown, then the lower, sweeping eastern branch
    [-52, 152, -3, 18, 13, 18, 2],
    [-59, 146, -10, 18, 14, 16, 2],
    [-44, 145, 5, 20, 14, 17, 4],
    [-34, 136, 8, 19, 14, 18, 1],
    [-55, 133, -13, 22, 17, 17, 1],
    [-46, 123, -16, 22, 17, 18, 0],
    [-34, 121, -5, 18, 14, 19, 3],
    [-24, 112, -24, 23, 15, 16, 0],
    [-67, 106, 12, 20, 14, 15, 1],
    [-61, 99, 22, 18, 13, 13, 3],
    [-44, 101, 29, 20, 15, 19, 1],
    [-28, 94, 32, 19, 13, 15, 0],
    [45, 148, -4, 20, 16, 19, 2],
    [32, 139, 3, 19, 14, 17, 4],
    [58, 134, 0, 23, 15, 17, 2],
    [43, 123, -14, 24, 15, 20, 1],
    [31, 117, 16, 22, 16, 19, 3],
    [16, 113, 34, 18, 13, 15, 1],
    [69, 94, 13, 18, 12, 15, 3],
    [55, 88, 24, 21, 15, 14, 0],
    [53, 102, -2, 20, 13, 16, 4],
    [-3, 120, -34, 20, 15, 18, 1],
    [14, 117, -31, 18, 14, 19, 3],
    [-9, 104, -20, 21, 13, 17, 0],
  ];
  for (const [i, [x, y, z, rx, ry, rz, k]] of tiers.entries()) {
    const palette = leaf[k];
    crown.crown(x, y, z, rx, ry, rz, 620 + i, palette);
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6 + rng() * 0.35,
        scale = 0.35 + rng() * 0.22;
      const xx = x + Math.cos(a) * rx * 0.73,
        zz = z + Math.sin(a) * rz * 0.73;
      crown.crown(
        xx,
        y - 2 + rng() * 4,
        zz,
        rx * scale,
        ry * (0.52 + rng() * 0.35),
        rz * scale,
        850 + i * 8 + j,
        palette,
      );
      if (j % 2 === 0) {
        const hang = 3 + rng() * 7;
        close.wood(
          [
            [xx, y - 3, zz, 0.34],
            [xx + 0.38, y - 3 - hang * 0.6, zz + 0.1, 0.28],
            [xx - 0.25, y - 3 - hang, zz + 0.22, 0.08],
          ],
          1100 + i * 9 + j,
          tendril,
          5,
        );
        for (let k = 0; k < 5; k++) {
          const frac = (k + 0.65) / 5,
            theta = a + (k % 2 === 0 ? 1.2 : -1.2);
          close.blade(
            xx + 0.12,
            y - 3 - hang * frac,
            zz + 0.22,
            theta,
            1.35 + (1 - frac) * 1.8,
            1.25 + frac * 1.72,
            0.32 + (1 - frac) * 0.5,
            palette[k % 2 ? 2 : 3],
          );
        }
      }
      if (j === 1 || j === 4) close.block(xx, y + ry * 0.45, zz, 1.6 + rng() * 2, 0.8 + rng(), 2.7, palette[4]);
    }
  }
  // A hanging reliquary is small enough to walk beneath. These brass collars
  // and faint mint stones give a ghost-scale point of reference under the arch.
  for (const [index, [u, y, v, len]] of [
    [-3, 41, 2, 11],
    [6, 34, 4.3, 10],
    [17, 47, 0.5, 15],
    [-24, 76, 17, 23],
    [25, 76, 11, 12],
  ].entries()) {
    close.wood(
      [
        [u, y, v, 0.18],
        [u + 0.2, y - len * 0.56, v + 0.14, 0.14],
        [u + 0.5, y - len, v + 0.4, 0.11],
      ],
      1400 + index,
      tendril,
      6,
    );
    close.block(u + 0.5, y - len, v + 0.4, 1.0, 0.22, 0.95, 0xbc9167);
    lamps.crown(
      u + 0.5,
      y - len - 0.85,
      v + 0.4,
      0.59,
      1.61,
      0.58,
      1510 + index,
      [0x659389, 0x79ad9a, 0x94cdb4, 0xb6e1c6, 0xdaefd0],
    );
  }
  // Companion trees are wholly outside the southeastern entrance and the instruments.
  for (const [i, [u, v, h]] of [
    [-49, 12, 29],
    [-37, -30, 34],
    [-17, -45, 23],
    [27, -34, 26],
    [-47, 43, 18],
    [-61, -17, 20],
  ].entries()) {
    const y = floor(u, v),
      b = h * 0.11;
    path(
      [
        [u, y - 0.4, v, b],
        [u + 1, y + h * 0.39, v + 0.6, b * 0.72],
        [u - 1, y + h * 0.63, v + 0.3, b * 0.58],
        [u - 4, y + h * 0.8, v - 1, b * 0.18],
      ],
      1650 + i,
      bark,
      8,
      true,
      grove,
    );
    path(
      [
        [u + 0.4, y + h * 0.48, v, b * 0.61],
        [u + 4, y + h * 0.68, v - 1, b * 0.45],
        [u + 6, y + h * 0.76, v + 0.5, b * 0.15],
      ],
      1730 + i,
      bark,
      6,
      true,
      grove,
    );
    for (let j = 0; j < 3; j++)
      grove.crown(
        u + (j - 1) * h * 0.16,
        y + h * (j === 0 ? 0.91 : 0.79),
        v + (j % 2) * 2.4,
        h * 0.31,
        h * 0.25,
        h * 0.28,
        1800 + i * 4 + j,
        leaf[(i + j) % 4],
      );
  }
  // Pale bracts and dangling seed clusters appear on the same tree as the saved encounter.
  for (const [i, [u, y, v]] of [
    [8, 21, 5],
    [14, 12, 4],
    [19, 7, 1],
    [-6, 32, 6],
    [22, 11, 4],
    [38, 78, 13],
    [-22, 84, 24],
    [46, 127, -5],
    [-44, 147, 9],
    [32, 109, 27],
  ].entries()) {
    const near = y < 35,
      size = near ? 0.75 : 2.1;
    for (let j = 0; j < 5; j++) {
      const a = (j * tau) / 5 + 0.22,
        x = u + Math.cos(a) * size * 0.88,
        z = v + Math.sin(a) * size * 0.72;
      fruit.crown(
        x,
        y + Math.sin(a) * 0.5,
        z,
        size * 0.64,
        size * 1.65,
        size * 0.68,
        2000 + i * 6 + j,
        [0xd39249, 0xe8ac57, 0xffc76e, 0xffdd91, 0xffecc2],
      );
    }
    for (const sign of [-1, 1])
      fruit.crown(
        u + sign * size * 0.93,
        y + size * 0.83,
        v + 0.16,
        size * 0.89,
        size * 0.34,
        size * 0.72,
        2200 + i + (sign + 1),
        [0xa2bca1, 0xc9d4b5, 0xe2dfc1, 0xe9e6d0, 0xfff0d7],
      );
  }
  const ordinary = mistMaterial(scene),
    light = mistMaterial(scene, true);
  const all: THREE.Mesh[] = [];
  function mesh(data: TreeFacets, name: string, glowing = false) {
    const m = new THREE.Mesh(data.geometry(), glowing ? light.mat : ordinary.mat);
    m.name = name;
    m.receiveShadow = !glowing;
    root.add(m);
    all.push(m);
    return m;
  }
  const boleMesh = mesh(body, "Ancient buttresses and boughs"),
    crownMesh = mesh(crown, "Forked crown");
  const grain = mesh(close, "Bark, tendrils and reliquaries"),
    understory = mesh(grove, "Daark understory");
  const glow = mesh(lamps, "Seed lamps", true),
    bloom = mesh(fruit, "Golden FUD seed clusters", true);
  bloom.visible = false;
  let awake = false;
  function state(event: Event) {
    const payload = (event as CustomEvent).detail;
    const found =
      (payload?.sites as StateRow[] | undefined)?.find((s) => s.id === "fud-moth") ??
      (payload?.id === "fud-moth" ? payload : undefined);
    if (found) {
      awake = !!found.complete;
      bloom.visible = awake;
    }
  }
  window.addEventListener("gotchiverse:regional-state", state);
  function update(pos: THREE.Vector3) {
    const d = Math.hypot(pos.x - FUD_TREE.x, pos.z - FUD_TREE.z);
    root.visible = d < FUD_TREE.sight;
    if (!root.visible) return;
    // Main bough and crown geometry is never swapped, billboarding or rescaled.
    // The eye sees the real fork even when only a few pixels high from Lantern Court.
    const t = THREE.MathUtils.smoothstep(d, 85, 1970);
    const fade = THREE.MathUtils.smoothstep(d, 2500, FUD_TREE.sight);
    const haze = 0.51 * t + fade * (1 - 0.51 * t);
    ordinary.haze.value = haze;
    light.haze.value = haze;
    grain.visible = d < 420;
    understory.visible = d < 590;
    glow.visible = d < 540;
    bloom.visible = awake;
    boleMesh.castShadow = d < 125;
    crownMesh.castShadow = d < 170;
  }
  function collides(wx: number, wy: number, wz: number, r: number, height: number) {
    const dx = wx - FUD_TREE.x,
      dz = wz - FUD_TREE.z;
    if (Math.abs(dx) > 105 || Math.abs(dz) > 100 || wy > FUD_TREE.y + 49) return false;
    const ux = cs * dx - sn * dz,
      vz = sn * dx + cs * dz,
      py = wy - FUD_TREE.y;
    for (const { a, b, radius } of solids) {
      if (py + height < Math.min(a[1], b[1]) - radius || py > Math.max(a[1], b[1]) + radius) continue;
      const ex = b[0] - a[0],
        ez = b[2] - a[2],
        ey = b[1] - a[1],
        flat = ex * ex + ez * ez;
      // The nearest point on a tapered limb to a vertical player segment may be
      // level with the feet, head, or anywhere between when the root lies flat.
      const h = py + height * 0.52;
      const t = Math.max(0, Math.min(1, ((ux - a[0]) * ex + (vz - a[2]) * ez + (h - a[1]) * ey) / (flat + ey * ey || 1)));
      const axisY = a[1] + t * ey,
        dy = Math.max(0, py - axisY, axisY - py - height);
      const rad = a[3] + t * (b[3] - a[3]) + r;
      if ((ux - a[0] - t * ex) ** 2 + (vz - a[2] - t * ez) ** 2 + dy * dy < rad * rad) return true;
    }
    return false;
  }
  return {
    update,
    collides,
    dispose() {
      window.removeEventListener("gotchiverse:regional-state", state);
      scene.remove(root);
      all.forEach((m) => m.geometry.dispose());
      ordinary.mat.dispose();
      light.mat.dispose();
    },
  };
}
