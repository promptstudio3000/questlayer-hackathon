import {pitchSurfaces} from "./pitch-moth-surface";
import {pitchMothModel} from "./pitch-moth-model";
import {northernCollisions} from "./northern-collision";
import {buildNorthernStation} from "./northern-station-model";
import { windcutDesk } from "./windcut-models";
import { shiftBoard, tideglassLine } from "./tideglass-models";
// Each moving limb or chime is a single instanced draw. Nearby landmarks alone
// participate in rendering and picking. All interaction IDs come from the atlas.
import * as THREE from "three";
import { pixelSurface } from "./pixel-surface";
import { northSurveyModel } from "./north-survey-model";
import {
  buildSoundingSkiff,
  buildWakeGuard,
  dressWakeTrail,
} from "./wake-models";

type Site = { id: string; x: number; y?: number; z: number };
type Encounter = {
  id: string;
  awake?: boolean;
  intent?: string;
  phase?: string;
  round?: number;
  chimes?: number[] | number;
  complete?: boolean;
};
type Box = [number, number, number, number, number, number, number, number?];
type Landmark = {
  root: THREE.Group;
  id: string;
  state?: Encounter;
  animate?: (state: Encounter | undefined, t: number) => void;
};
const ink = 0x302937,
  plum = 0x503953,
  amethyst = 0x8a668d,
  slate = 0x665878,
  stone = 0xab93a6;
const wood = 0x654338,
  bark = 0x865c45,
  brass = 0xb57942,
  gold = 0xf4c077,
  ivory = 0xffe5ae;
const leaf = 0x449777,
  mint = 0x94e0af,
  copper = 0xcf7b50,
  rose = 0xf17580,
  cyan = 0x79cfce;

export function createRegionalModels(
  scene: THREE.Scene,
  sites: readonly Site[],
  frontier?: {
    biome: number;
    signal: Site;
    ground: (x: number, z: number) => number;
  },
  sightDistance=300,
) {
  const fieldCollision=northernCollisions();
  const mothSurfaces=pitchSurfaces();
  const geo = new THREE.BoxGeometry(1, 1, 1),
    mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  pixelSurface(mat);
  const landmarks: Landmark[] = [],
    batches: THREE.InstancedMesh[] = [];
  const part = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    r = 0,
  ): Box => [x, y, z, w, h, d, c, r];
  function batch(parent: THREE.Object3D, id: string, boxes: Box[]) {
    const mesh = new THREE.InstancedMesh(geo, mat, boxes.length),
      matrix = new THREE.Matrix4();
    boxes.forEach(([x, y, z, w, h, d, c, r], i) => {
      matrix
        .makeRotationZ(r || 0)
        .scale(new THREE.Vector3(w, h, d))
        .setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(c));
    });
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    mesh.userData.siteId = id;
    parent.add(mesh);
    batches.push(mesh);
    return mesh;
  }
  function make(s: Site) {
    const root = new THREE.Group();
    root.position.set(s.x, s.y ?? 15, s.z);
    root.visible = false;
    root.name = s.id;
    scene.add(root);
    const entry: Landmark = { root, id: s.id };
    landmarks.push(entry);
    return entry;
  }
  function beetle(s: Site) {
    const entry = make(s),
      base = entry.root;
    const arena = s.id === "arena-spar";
    const machine = new THREE.Group();
    base.add(machine);
    machine.scale.setScalar(arena ? 1.23 : 0.86);
    const shell = arena ? 0x376779 : 0x94495a,
      plate = arena ? cyan : rose;
    const body: Box[] = [
      part(0, 1.22, 0, 1.8, 0.84, 1.64, ink),
      part(0, 1.46, -0.18, 1.96, 0.59, 1.54, shell),
      part(0, 1.82, -0.26, 1.52, 0.33, 1.25, shell),
      part(0, 2, -0.33, 1.06, 0.19, 0.82, brass),
      part(0, 1.86, -0.16, 0.18, 0.42, 1.38, gold),
      part(0, 1.32, 0.87, 1.39, 0.75, 0.37, brass),
      part(0, 1.41, 1.09, 1.13, 0.44, 0.15, ink),
      part(0, 1.42, 1.19, 0.53, 0.24, 0.07, ivory),
      part(0, 1.42, 1.25, 0.13, 0.2, 0.09, ink),
      part(0, 0.97, 1.04, 0.63, 0.18, 0.29, copper),
    ];
    for (const side of [-1, 1]) {
      for (const z of [-0.66, 0, 0.61]) {
        body.push(
          part(side * 1.04, 0.77, z, 0.75, 0.26, 0.26, brass, side * 0.39),
          part(side * 1.36, 0.49, z, 0.27, 0.68, 0.29, ink, -side * 0.25),
          part(side * 1.44, 0.18, z + 0.095, 0.4, 0.22, 0.52, brass),
        );
      }
      body.push(
        part(side * 0.65, 1.48, 0.99, 0.17, 0.13, 0.16, ivory),
        part(side * 0.6, 1.81, -0.21, 0.22, 0.085, 0.82, plate),
      );
    }
    // The harbour trainer carries a striped rescue float and a pennant. The arena
    // veteran has a tall, forked resonator and two sets of brass sound pipes.
    if (arena) {
      for (const side of [-1, 1]) {
        body.push(
          part(side * 0.83, 2.2, -0.38, 0.28, 0.97, 0.4, brass, -side * 0.22),
          part(side * 0.98, 2.78, -0.38, 0.25, 0.36, 0.32, ivory, side * 0.28),
        );
        for (let i = 0; i < 3; i++) {
          const x = side * (0.72 + i * 0.22),
            h = 0.48 + i * 0.27;
          body.push(
            part(x, 1.72 + h / 2, -0.75, 0.19, h, 0.22, copper),
            part(x, 1.73 + h, -0.75, 0.24, 0.1, 0.27, gold),
          );
        }
      }
    } else {
      const white = 0xffeac0,
        red = 0xef775a;
      body.push(
        part(0, 1.27, -0.98, 0.96, 0.2, 0.22, white),
        part(0, 1.85, -0.98, 0.96, 0.2, 0.22, white),
        part(-0.51, 1.57, -0.98, 0.2, 0.53, 0.22, red),
        part(0.51, 1.57, -0.98, 0.2, 0.53, 0.22, red),
        part(-0.28, 1.85, -1.0, 0.21, 0.22, 0.23, red),
        part(0.28, 1.27, -1.0, 0.21, 0.22, 0.23, red),
        part(-0.81, 2.24, -0.45, 0.1, 1.24, 0.1, brass),
        part(-0.52, 2.7, -0.45, 0.56, 0.3, 0.11, ivory),
        part(-0.38, 2.6, -0.45, 0.29, 0.18, 0.12, rose),
      );
    }
    const shellMesh = batch(machine, s.id, body);
    const arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.67, 1.18, 0.91);
      machine.add(arm);
      batch(arm, s.id, [
        part(side * 0.18, -0.11, 0.2, 0.42, 0.33, 0.52, brass),
        part(side * 0.33, -0.12, 0.51, 0.28, 0.33, 0.55, copper),
        part(side * 0.25, 0.02, 0.81, 0.29, 0.47, 0.31, ivory),
        part(side * 0.16, 0.27, 0.83, 0.2, 0.17, 0.22, ivory),
      ]);
      return arm;
    });
    const bell = new THREE.Group();
    bell.position.set(0, 2, 0);
    machine.add(bell);
    batch(bell, s.id, [
      part(0, 0.34, -0.14, 0.14, 0.68, 0.14, ink),
      part(0, 0.68, -0.14, 0.65, 0.17, 0.25, brass),
      part(0, 0.53, -0.14, 0.47, 0.23, 0.28, gold),
      part(0, 0.43, -0.14, 0.6, 0.1, 0.36, gold),
      part(0, 0.33, -0.14, 0.16, 0.16, 0.15, ink),
    ]);
    const crest = batch(machine, s.id, [
      part(0, 0, 0, 0.43, 0.43, 0.1, plate, Math.PI / 4),
      part(0, 0, 0.07, 0.13, 0.21, 0.07, ink),
    ]);
    crest.position.set(0, 2.72, 0.1);
    // Slabs sit against the ground instead of raising the authoritative interaction point.
    const paving: Box[] = [part(0, 0.035, 0, 3.25, 0.07, 2.95, slate)];
    for (const side of [-1, 1]) {
      paving.push(
        part(side * 1.58, 0.1, 0, 0.16, 0.16, 3.05, brass),
        part(side * 1.33, 0.12, 1.13, 0.41, 0.11, 0.19, ivory),
        part(side * 1.33, 0.12, -1.13, 0.41, 0.11, 0.19, ivory),
      );
    }
    batch(base, s.id, paving);
    entry.animate = (s, t) => {
      const cue = (s?.intent ?? "").toLowerCase(),
        phase = (s?.phase ?? "").toLowerCase();
      const won = phase === "won" || (!phase && !!s?.complete),
        inactive = phase === "lost" || won;
      const sweep = !inactive && cue === "sweep",
        charge = !inactive && cue === "charge",
        lunge = !inactive && cue === "lunge";
      machine.rotation.x = charge ? 0.15 : lunge ? -0.16 : inactive ? 0.17 : 0;
      shellMesh.scale.y = charge ? 0.8 : 1;
      for (const [i, arm] of arms.entries()) {
        const side = i ? 1 : -1;
        arm.rotation.y =
          side * (sweep ? 1.14 : charge ? 0.36 : lunge ? -0.17 : 0);
        arm.rotation.x = lunge
          ? i
            ? -0.96
            : 0.53
          : sweep
            ? -0.3
            : charge
              ? 0.36
              : inactive
                ? 0.45
                : -0.1;
        arm.rotation.z = side * (charge ? 0.66 : sweep ? -0.4 : 0);
      }
      crest.visible = !!s?.intent || inactive;
      crest.scale.set(
        sweep ? 2.15 : charge ? 1.34 : 0.66,
        lunge ? 1.78 : charge ? 1.34 : 0.73,
        1,
      );
      const color = inactive ? mint : sweep ? rose : charge ? gold : cyan;
      if (crest.userData.color !== color) {
        crest.setColorAt(0, new THREE.Color(color));
        crest.instanceColor!.needsUpdate = true;
        crest.userData.color = color;
      }
      bell.scale.y = charge ? 1.6 : 1;
      bell.rotation.z = charge ? Math.sin(t * 6) * 0.14 : 0;
      machine.position.y = charge ? -0.11 : lunge ? 0.06 : 0;
    };
  }
  function treeShrine(s: Site) {
    const { root } = make(s);
    const b: Box[] = [
      part(0, 0.13, 0, 3.5, 0.26, 2.15, slate),
      part(0, 0.33, 0, 3.1, 0.17, 1.82, stone),
      part(0, 0.89, -0.46, 0.67, 1.3, 0.64, wood),
      part(-0.35, 1.42, -0.45, 0.39, 1.04, 0.46, bark, 0.6),
      part(0.42, 1.53, -0.45, 0.32, 1.2, 0.42, bark, -0.59),
      part(0, 1.81, -0.43, 2.2, 0.55, 0.36, wood),
      part(0, 2.12, -0.43, 2.54, 0.18, 0.47, brass),
      part(-0.84, 2.3, -0.4, 0.75, 0.27, 0.36, leaf),
      part(0.73, 2.36, -0.44, 0.9, 0.31, 0.35, mint),
    ];
    // Bronze shrine tablet displays the three root notes in the same vocabulary as the chimes.
    for (let n = 1; n <= 3; n++)
      for (let k = 0; k < n; k++)
        b.push(
          part(
            (n - 2) * 0.65 + (k - (n - 1) / 2) * 0.13,
            1.82,
            -0.21,
            0.1,
            0.17,
            0.07,
            gold,
          ),
        );
    for (const side of [-1, 1])
      b.push(
        part(side * 0.8, 0.52, 0.03, 1.12, 0.28, 0.35, bark, -side * 0.16),
        part(side * 1.35, 0.39, 0.22, 0.41, 0.16, 0.42, leaf),
      );
    batch(root, s.id, b);
  }
  function chime(s: Site, n: number) {
    const entry = make(s),
      root = entry.root;
    const tint = [gold, cyan, 0xd89bcd][n - 1];
    const b: Box[] = [
      part(0, 0.13, 0, 1.48, 0.26, 1.36, slate),
      part(0, 0.34, 0, 1.17, 0.19, 1.12, stone),
      part(-0.39, 1.23, -0.12, 0.22, 1.7, 0.28, wood),
      part(-0.25, 2.04, -0.12, 0.32, 0.53, 0.29, bark, -0.58),
      part(0.16, 2.25, -0.12, 1.1, 0.23, 0.35, bark),
      part(0.62, 2.42, -0.1, 0.5, 0.21, 0.27, leaf, 0.29),
    ];
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 0.32 + 0.1;
      b.push(
        part(x, 2.5 + (k % 2) * 0.055, -0.13, 0.14, 0.32, 0.16, leaf),
        part(x, 2.71 + (k % 2) * 0.055, -0.13, 0.23, 0.29, 0.25, tint),
      );
    }
    // Isolated pale square hoops are the playable field clue. Each encloses
    // open air and can be counted from either face of the branch.
    for (let k = 0; k < n; k++) {
      const yy = 1.25 + k * 0.53,
        xx = -0.71;
      for (const edge of [-1, 1]) {
        b.push(
          part(xx + edge * 0.29, yy, 0.09, 0.105, 0.43, 0.15, 0xffeed3),
          part(xx, yy + edge * 0.21, 0.09, 0.66, 0.1, 0.15, 0xffeed3),
        );
      }
    }
    const bell = new THREE.Group();
    root.add(bell);
    bell.position.set(0.21, 2.13, -0.12);
    batch(root, s.id, b);
    const pipes: Box[] = [];
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 0.28,
        length = 0.65 + 0.18 * k;
      pipes.push(
        part(x, -0.19, 0, 0.043, 0.38, 0.042, ink),
        part(x, -0.36 - length / 2, 0, 0.18, length, 0.21, tint),
        part(x, -0.36 - length, 0, 0.26, 0.12, 0.27, brass),
        part(x, -0.47 - length, 0, 0.13, 0.12, 0.13, wood),
      );
    }
    batch(bell, s.id, pipes);
    const glow = batch(root, s.id, [
      part(0, 0.53, 0.5, 0.2, 0.2, 0.16, mint, Math.PI / 4),
    ]);
    entry.animate = (st, t) => {
      const progress = st?.chimes;
      const lit =
        st?.complete ||
        (typeof progress === "number" ? progress >= n : progress?.includes(n));
      glow.visible = !!lit;
      bell.rotation.z = lit ? Math.sin(t * 2 + n) * 0.07 : 0;
    };
  }
  for (const s of sites) {
    if (s.id==="tideglass-works") shiftBoard(make(s).root,batch);
    else if (s.id.startsWith("tideglass-")){
      const entry=make(s);entry.animate=tideglassLine(s.id,entry.root,batch);
    } else if (s.id === "echo-wreck" && frontier) {
      const entry = make(s);
      entry.animate = buildSoundingSkiff(entry.root, batch, frontier.biome);
      const guard = sites.find((g) => g.id === "wake-guard");
      if (guard)
        dressWakeTrail(
          entry.root,
          frontier.signal,
          s,
          guard,
          frontier.ground,
          frontier.biome,
          batch,
        );
    } else if (s.id === "wake-guard" && frontier) {
      const entry = make(s);
      entry.animate = buildWakeGuard(entry.root, batch, frontier.biome);
    } else if (s.id === "arena-spar" || s.id === "tide-spar") beetle(s);
    else if(s.id.startsWith("north-")){
      const entry=make(s);
      entry.animate=buildNorthernStation(entry.root,s.id,(parent,id,parts)=>{
        const mesh=batch(parent,id,parts);
        fieldCollision.register(parent,mesh,parts);
        return mesh;
      });
    }
    else if (s.id === "windcut-survey" || s.id === "windcut-arch") {
      const entry = make(s);
      windcutDesk(entry.root, (boxes) => batch(entry.root, s.id, boxes), s.id);
      const seal = batch(entry.root, s.id, [
        s.id === "windcut-survey"
          ? part(0.08, 1.19, -2.22, 0.19, 0.08, 0.24, mint)
          : part(0, 0.87, -1.85, 0.27, 0.09, 0.36, mint),
      ]);
      seal.visible = false;
      entry.animate = (state) => { seal.visible = !!state?.complete; };
    }
    else if (s.id==="fud-moth" || s.id.startsWith("fud-pod-")) {
      const entry=make(s);entry.animate=pitchMothModel(entry.root,s.id,batch,mothSurfaces.surface);
    }
    else if (s.id === "fud-chimes") treeShrine(s);
    else if (s.id === "line-relay" || s.id === "lake-sluice") {
      const entry = make(s);
      entry.animate = northSurveyModel(s.id, entry.root, (group, boxes) =>
        batch(group, s.id, boxes),
      );
    } else {
      const n = ["fud-one", "fud-two", "fud-three"].indexOf(s.id) + 1;
      if (n) chime(s, n);
    }
  }
  function apply(row: Encounter) {
    for (const l of landmarks)
      if (
        l.id === row.id ||
        (row.id === "fud-chimes" && ["fud-one","fud-two","fud-three"].includes(l.id))
      )
        l.state = row;
  }
  const onState = (e: Event) => {
    const d = (e as CustomEvent).detail;
    if (Array.isArray(d?.sites)) d.sites.forEach(apply);
    else if (d?.id) apply(d);
  };
  window.addEventListener("gotchiverse:regional-state", onState);
  function update(pos: THREE.Vector3, t: number, reduced: boolean) {
    for (const l of landmarks) {
      const d =
        (pos.x - l.root.position.x) ** 2 + (pos.z - l.root.position.z) ** 2;
      const landmark = l.id.startsWith("north-") || l.id==="line-relay" || l.id==="lake-sluice" || l.id==="echo-wreck";
      l.root.visible = d < (landmark ? sightDistance : 82) ** 2;
      if (l.root.visible) l.animate?.(l.state, reduced ? 0 : t);
    }
  }
  function visibleInScene(mesh:THREE.Object3D){
    for(let node:THREE.Object3D|null=mesh;node;node=node.parent)if(!node.visible)return false;
    return true;
  }
  const pickables = () =>
    [...batches,...mothSurfaces.meshes].filter(visibleInScene);
  return {
    update,
    pickables,
    collides:fieldCollision.collides,
    dispose() {
      window.removeEventListener("gotchiverse:regional-state", onState);
      for (const l of landmarks) scene.remove(l.root);
      for (const b of batches) b.dispose();
      mothSurfaces.dispose();
      mat.dispose();
      geo.dispose();
    },
  };
}
