// Shapes are grouped by moving part so a whole articulated claw, wing or
// trail of reeds shares its material and draw call.
import * as THREE from "three";
export type WakeBox = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number?,
];
type Site = { id: string; x: number; z: number; y?: number };
type Cue = { intent?: string; phase?: string; complete?: boolean };
type Batch = (
  parent: THREE.Object3D,
  id: string,
  boxes: WakeBox[],
) => THREE.InstancedMesh;
const soot = 0x30303d,
  iron = 0x53646a,
  copper = 0xb86a4a,
  verdigris = 0x4a9091;
const oak = 0x875746,
  darkWood = 0x624443,
  brass = 0xc79256,
  gold = 0xf3c376,
  ivory = 0xffeac2;
const salt = 0xa5d1c7,
  pulse = 0x87f1cf,
  rose = 0xdc7879;
const pigments = [
  { shell: 0x396f69, light: 0x88c1a0, dark: 0x314e50, mark: 0xf5c774 },
  { shell: 0xb34f42, light: 0xf29349, dark: 0x663c4b, mark: 0xffc97a },
  { shell: 0x88669f, light: 0xd3a9cf, dark: 0x514966, mark: 0xe0ba72 },
  { shell: 0x426c75, light: 0x8fc4ae, dark: 0x344b61, mark: 0xe8b4c6 },
];
const part = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: number,
  r = 0,
): WakeBox => [x, y, z, w, h, d, c, r];
const section = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
export function buildSoundingSkiff(
  root: THREE.Group,
  batch: Batch,
  biome: number,
) {
  const id = "echo-wreck",
    hull: WakeBox[] = [],
    keel = -2.65,
    pig = pigments[biome];
  // A broken seven-plank survey skiff. A ragged opening in the bow exposes the ribs.
  for (let j = -3; j <= 3; j++) {
    const w = [0.6, 1.24, 1.74, 1.94, 1.8, 1.44, 0.68][j + 3],
      x = j * 0.94,
      raised = Math.max(0, Math.abs(j) - 1) * 0.13;
    hull.push(
      part(x, 0.3 + raised, keel, 1.04, 0.38, w + 0.15, darkWood),
      part(x, 0.54 + raised, keel, 1, 0.13, w + 0.23, oak),
    );
    for (const side of [-1, 1]) {
      if (side === 1 && j === 2) continue;
      const high = j === -3 ? 0.53 : 0.78;
      hull.push(
        part(
          x,
          0.65 + raised,
          keel + side * w * 0.48,
          0.99,
          0.51,
          0.21,
          j % 2 ? oak : darkWood,
        ),
        part(
          x,
          0.74 + high * 0.4 + raised,
          keel + side * (w * 0.53),
          1.03,
          0.19,
          0.21,
          verdigris,
        ),
        part(
          x,
          1.02 + raised,
          keel + side * (w * 0.55),
          0.99,
          0.13,
          0.23,
          brass,
        ),
      );
      for (const ox of [-0.31, 0.3])
        hull.push(
          part(
            x + ox,
            0.74 + raised,
            keel + side * (w * 0.49 + 0.12),
            0.071,
            0.075,
            0.06,
            gold,
          ),
        );
      hull.push(
        part(
          x - 0.42,
          0.75 + raised,
          keel + side * (w * 0.52 - 0.13),
          0.13,
          0.55,
          0.19,
          brass,
        ),
      );
    }
  }
  hull.push(
    part(3.1, 1.1, keel, 0.28, 1.25, 0.32, oak, -0.3),
    part(3.31, 1.7, keel, 0.29, 0.19, 0.42, brass),
    part(-2.87, 0.87, keel - 0.26, 0.28, 1.0, 0.3, darkWood, 0.18),
    part(-0.7, 0.67, keel, 0.7, 0.28, 1.88, oak),
    part(-1.32, 0.97, keel, 0.93, 0.72, 0.69, iron),
    part(-1.32, 1.35, keel, 0.99, 0.14, 0.75, brass),
    part(-1.32, 1.44, keel, 0.58, 0.11, 0.51, verdigris),
  );
  // Raised broken spar and boom hold the still-working sounding bell.
  hull.push(
    part(0.26, 2.15, keel, 0.23, 3.7, 0.26, darkWood, 0.045),
    part(0.22, 3.8, keel, 0.34, 0.18, 0.36, brass),
    part(0.67, 3.48, keel, 1.24, 0.16, 0.22, oak),
    part(0.89, 3.48, keel + 0.44, 0.2, 0.18, 1.05, oak),
    part(0.88, 3.22, keel + 0.91, 0.07, 0.58, 0.07, iron),
  );
  for (let j = 0; j < 5; j++)
    hull.push(
      part(
        -0.08 - j * 0.21,
        3.2 - j * 0.14,
        keel - 0.04,
        0.25,
        0.77 - j * 0.082,
        0.085,
        j % 2 ? 0x8cb7ae : 0xb3b6a1,
      ),
    );
  // Small windlass and a coil of square cable at the torn stern.
  for (const z of [-0.25, 0.25])
    hull.push(part(-2.02, 0.9, keel + z, 0.22, 0.6, 0.16, brass));
  hull.push(
    part(-2.03, 1.11, keel, 0.25, 0.28, 0.77, iron),
    part(-2.24, 1.23, keel + 0.46, 0.45, 0.12, 0.13, brass),
  );
  for (let i = 0; i < 3; i++) {
    const x = -2.17 + i * 0.24;
    hull.push(part(x, 0.81, keel + 0.75, 0.1, 0.53, 0.19, salt));
  }
  // Beached sounding lead, tow line and striped buoy point to the instrument at shore.
  hull.push(
    part(2.13, 0.13, -0.38, 1.42, 0.11, 0.13, oak, -0.04),
    part(2.81, 0.28, -0.38, 0.51, 0.49, 0.42, iron),
    part(-2.52, 0.41, -0.54, 0.42, 0.66, 0.41, pig.shell),
    part(-2.52, 0.54, -0.54, 0.46, 0.15, 0.43, ivory),
  );
  batch(root, id, hull);
  const bell = section(root, 0.89, 2.98, keel + 0.91);
  batch(bell, id, [
    part(0, -0.06, 0, 0.33, 0.22, 0.33, brass),
    part(0, -0.25, 0, 0.51, 0.24, 0.5, gold),
    part(0, -0.43, 0, 0.7, 0.15, 0.67, brass),
    part(0, -0.47, 0, 0.76, 0.1, 0.74, gold),
    part(0, -0.59, 0, 0.14, 0.23, 0.14, iron),
  ]);
  const closed = batch(root, id, [
    part(-1.32, 1.57, keel - 0.08, 0.83, 0.14, 0.57, darkWood),
    part(-1.32, 1.65, keel + 0.08, 0.33, 0.1, 0.1, brass),
  ]);
  const answer = batch(root, id, [
    part(-1.32, 1.82, keel - 0.26, 0.83, 0.79, 0.13, verdigris),
    part(-1.32, 1.91, keel - 0.17, 0.57, 0.46, 0.09, soot),
    part(-1.32, 1.9, keel - 0.1, 0.33, 0.33, 0.07, pulse, Math.PI / 4),
    part(-1.32, 1.9, keel - 0.04, 0.13, 0.13, 0.06, iron),
    part(0.26, 4.2, keel, 0.07, 0.72, 0.07, brass),
    part(0.61, 4.43, keel, 0.73, 0.26, 0.13, pulse),
    part(0.44, 4.22, keel, 0.39, 0.17, 0.13, pulse),
  ]);
  return (state: Cue | undefined, t: number) => {
    const read = !!state?.complete;
    closed.visible = !read;
    answer.visible = read;
    bell.rotation.z = read ? 0.23 : Math.sin(t * 2.7) * 0.11;
  };
}

export function buildWakeGuard(root: THREE.Group, batch: Batch, biome: number) {
  const id = "wake-guard",
    p = pigments[biome],
    g = section(root),
    body: WakeBox[] = [];
  const legs: THREE.Group[] = [],
    arms: THREE.Group[] = [],
    feelers: THREE.Group[] = [];
  const span = biome === 3 ? 1.35 : biome === 0 ? 1.1 : 1;
  body.push(
    part(0, 1.18, 0, 1.34, 0.72, 1.56, p.dark),
    part(0, 1.58, -0.2, 1.27, 0.42, 1.3, p.shell),
    part(0, 1.8, -0.22, 0.84, 0.15, 1.07, p.light),
    part(0, 1.3, 0.81, 0.98, 0.44, 0.49, p.shell),
    part(0, 1.4, 1.08, 0.7, 0.25, 0.1, soot),
  );
  for (const side of [-1, 1]) {
    body.push(
      part(side * 0.21, 1.43, 1.15, 0.14, 0.13, 0.081, ivory),
      part(side * 0.2, 1.43, 1.2, 0.06, 0.11, 0.045, soot),
    );
    for (let j = 0; j < 3; j++) {
      const z = -0.62 + j * 0.51,
        leg = section(g, side * 0.53, 0.92, z);
      legs.push(leg);
      const long = biome === 0 ? 1.23 : biome === 1 ? 0.9 : 0.71;
      batch(leg, id, [
        part(
          side * long * 0.48,
          -0.14,
          0,
          long,
          0.21,
          0.22,
          p.shell,
          -side * 0.28,
        ),
        part(
          side * long * 0.94,
          -0.44,
          0.04,
          0.19,
          0.67,
          0.22,
          p.dark,
          side * 0.2,
        ),
        part(side * (long + 0.07), -0.76, 0.17, 0.31, 0.14, 0.38, p.light),
      ]);
    }
    const arm = section(g, side * 0.55, 1.33, 0.28);
    arms.push(arm);
    const a: WakeBox[] = [];
    if (biome === 1) {
      // Broad, asymmetric crushing pincers and eye stalks distinguish the cinder crab.
      const size = side === 1 ? 1.16 : 0.9;
      arm.scale.setScalar(size);
      a.push(
        part(side * 0.62, 0.08, 0.5, 0.98, 0.47, 0.64, p.shell, -side * 0.18),
        part(side * 1.05, 0.2, 0.74, 0.64, 0.66, 0.68, p.light),
        part(side * 1.13, 0.49, 0.93, 0.3, 0.31, 0.44, p.mark),
        part(side * 0.82, 0.38, 1.1, 0.24, 0.25, 0.65, p.shell),
        part(side * 0.94, 0.05, 1.04, 0.32, 0.22, 0.56, p.dark),
      );
      body.push(
        part(side * 0.4, 1.86, 0.9, 0.14, 0.73, 0.14, p.shell, -side * 0.2),
        part(side * 0.45, 2.2, 0.92, 0.3, 0.25, 0.26, ivory),
      );
    } else if (biome === 2) {
      // Twin rippled wing cases end in long forked tuning tines.
      a.push(
        part(side * 0.41, 0.11, 0.46, 0.62, 0.28, 0.71, p.shell),
        part(side * 0.64, 0.14, 0.92, 0.18, 0.25, 1.05, brass),
        part(side * 0.85, 0.14, 1.18, 0.13, 0.18, 0.76, p.light),
        part(side * 0.46, 0.14, 1.18, 0.13, 0.18, 0.76, p.light),
      );
      body.push(
        part(side * 0.4, 1.82, -0.25, 0.61, 0.27, 1.4, p.shell),
        part(side * 0.4, 1.99, -0.2, 0.23, 0.09, 0.91, p.mark),
      );
    } else {
      // Fen skipper: narrow translucent wings; bellwood moth: stair-edged eyespots.
      const wing = biome === 3;
      for (let j = 0; j < (wing ? 6 : 4); j++) {
        const x = 0.27 + j * (wing ? 0.32 : 0.35),
          depth = wing ? 1.37 - j * 0.13 : 0.46 - j * 0.045;
        a.push(
          part(
            side * x,
            0.38 + j * 0.12,
            -0.51 + j * (wing ? 0.05 : 0.13),
            0.39,
            0.16,
            depth,
            j % 2 ? p.shell : p.light,
            side * 0.21,
          ),
        );
        if (wing)
          a.push(
            part(
              side * x,
              0.42 + j * 0.12,
              0.24 + j * 0.09,
              0.39,
              0.11,
              0.39,
              j % 2 ? p.dark : p.mark,
              side * 0.21,
            ),
          );
      }
      if (wing)
        a.push(
          part(side * 1.37, 0.9, -0.42, 0.58, 0.11, 0.6, p.dark),
          part(side * 1.36, 0.968, -0.41, 0.32, 0.06, 0.34, p.mark),
        );
      else
        a.push(
          part(side * 0.62, 0.19, 0.76, 0.2, 0.19, 1.13, p.light),
          part(side * 0.63, 0.22, 1.34, 0.29, 0.18, 0.18, p.mark),
        );
    }
    batch(arm, id, a);
    const horn = section(g, side * 0.37, 1.72, 0.57);
    feelers.push(horn);
    batch(horn, id, [
      part(side * 0.11, 0.33, 0, 0.115, 0.73, 0.12, p.dark, -side * 0.32),
      part(side * 0.24, 0.72, 0, 0.16, 0.23, 0.16, p.mark),
      part(side * 0.26, 0.88, 0, 0.23, 0.16, 0.2, ivory),
    ]);
  }
  for (let k = 0; k < 3; k++)
    body.push(
      part(
        0,
        1.61 - k * 0.12,
        -1.03 - k * 0.3,
        0.66 - k * 0.13,
        0.3,
        0.42,
        k === 2 ? p.mark : p.shell,
      ),
    );
  batch(g, id, body);
  const chest = batch(g, id, [
    part(0, 1.13, 1.13, 0.35, 0.35, 0.08, p.mark, Math.PI / 4),
    part(0, 1.13, 1.19, 0.11, 0.11, 0.07, soot),
  ]);
  const gleam = batch(g, id, [
    part(0, 1.12, 1.17, 0.37, 0.37, 0.1, pulse, Math.PI / 4),
  ]);
  const crest = section(g, 0, 2.47, 0);
  batch(crest, id, [
    part(0, 0, 0, 0.49, 0.49, 0.1, p.mark, Math.PI / 4),
    part(0, 0, 0.07, 0.12, 0.19, 0.09, soot),
  ]);
  const cast = batch(root, id, [
    part(0, 0.13, 0.9, 0.57, 0.21, 0.51, brass),
    part(0, 0.27, 0.92, 0.37, 0.22, 0.34, pulse),
    part(0.33, 0.16, 0.9, 0.23, 0.19, 0.35, iron),
    part(-0.33, 0.16, 0.9, 0.23, 0.19, 0.35, iron),
  ]);
  return (s: Cue | undefined, t: number) => {
    const won = s?.phase === "won" || (!s?.phase && s?.complete),
      lost = s?.phase === "lost";
    const cue = !won && !lost ? s?.intent : undefined;
    const wide = cue === "sweep",
      charge = cue === "charge",
      lunge = cue === "lunge";
    g.position.y = won
      ? -0.48
      : charge
        ? -0.18
        : biome === 3
          ? 0.12 + Math.sin(t * 3) * 0.04
          : 0;
    g.rotation.x = won ? -0.22 : charge ? 0.14 : lunge ? -0.16 : 0;
    g.scale.set(span, won ? 0.79 : 1, 1);
    crest.visible = !!cue;
    gleam.visible = charge;
    chest.visible = !charge;
    cast.visible = !!won;
    crest.scale.set(
      wide ? 2.25 : charge ? 1.23 : 0.58,
      lunge ? 1.82 : charge ? 1.23 : 0.68,
      1,
    );
    for (const [i, a] of arms.entries()) {
      const side = i ? 1 : -1;
      a.rotation.y =
        side * (wide ? -0.63 : lunge ? (i ? 0.56 : -0.41) : won ? 0.44 : 0);
      a.rotation.z =
        side *
        (won
          ? -0.51
          : charge
            ? 0.58
            : wide
              ? 0.27
              : lunge
                ? i
                  ? 0.66
                  : -0.2
                : Math.sin(t * 2) * 0.045);
      a.rotation.x = lunge ? (i ? -0.98 : 0.31) : 0;
      feelers[i].rotation.x = won ? 0.95 : charge ? -0.53 : lunge ? 0.42 : 0.08;
    }
    for (const [i, l] of legs.entries())
      l.rotation.z = (i < 3 ? -1 : 1) * (charge ? -0.38 : won ? 0.68 : 0);
  };
}

// Biome-specific dressing flanks the shared walkable segments. The trail centre
// stays open, and each post is grounded against the actual local terrain.
export function dressWakeTrail(
  root: THREE.Group,
  signal: Site,
  wreck: Site,
  guard: Site,
  ground: (x: number, z: number) => number,
  biome: number,
  batch: Batch,
) {
  const pieces: WakeBox[] = [],
    p = pigments[biome];
  for (const [a, b] of [
    [signal, wreck],
    [wreck, guard],
  ]) {
    let i = 0;
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz),
      vx = dx / len,
      vz = dz / len;
    for (let d = 5; d < len - 4; d += 4.3, i++) {
      const side = i % 2 ? -1 : 1,
        offset = (3.0 + (i % 3) * 0.27) * side,
        wx = a.x + vx * d - vz * offset,
        wz = a.z + vz * d + vx * offset;
      const x = wx - wreck.x,
        y = ground(wx, wz) - (wreck.y ?? 15),
        z = wz - wreck.z;
      if (biome === 0) {
        for (let k = 0; k < 4; k++) {
          const h = 0.68 + (k % 3) * 0.3;
          pieces.push(
            part(
              x + k * 0.21,
              y + h * 0.5,
              z + (k % 2) * 0.22,
              0.1,
              h,
              0.1,
              k % 2 ? p.shell : p.light,
            ),
            part(
              x + k * 0.21,
              y + h + 0.07,
              z + (k % 2) * 0.22,
              0.18,
              0.26,
              0.16,
              copper,
            ),
          );
        }
      } else if (biome === 1) {
        pieces.push(
          part(x, y + 0.22, z, 0.82, 0.43, 0.73, p.dark),
          part(x + 0.18, y + 0.44, z, 0.61, 0.24, 0.52, soot),
          part(x + 0.18, y + 0.58, z, 0.36, 0.08, 0.31, p.light),
          part(x - 0.35, y + 0.12, z + 0.27, 0.3, 0.24, 0.33, p.shell),
        );
      } else if (biome === 2) {
        pieces.push(
          part(x, y + 0.78, z, 0.13, 1.55, 0.14, brass),
          part(x + 0.3, y + 1.38, z, 0.67, 0.24, 0.15, p.shell),
          part(x + 0.48, y + 1.18, z, 0.35, 0.16, 0.15, p.light),
          part(x - 0.17, y + 0.14, z, 0.64, 0.24, 0.5, p.dark),
        );
      } else {
        pieces.push(
          part(x, y + 0.63, z, 0.23, 1.24, 0.27, oak, -0.18),
          part(x + 0.32, y + 1.11, z, 0.73, 0.21, 0.43, p.light, 0.2),
          part(x + 0.57, y + 1.35, z, 0.6, 0.24, 0.51, p.shell),
          part(x + 0.7, y + 1.21, z, 0.19, 0.24, 0.18, p.mark),
        );
      }
    }
  }
  if (pieces.length) batch(root, "", pieces);
}
