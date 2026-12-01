// The Aarena as it is drawn: a round floor under the night, the closing ring,
// two gotchis (the official rigged starter model, posed by hand for every
// move) and their spells. The picture only shows what the shared engine
// (server/layer/duel-game.mjs) has decided; nothing here changes a duel.
import * as THREE from "three";
import { CLASSES, DUEL, MOVE, SPELLS, ULTS, ringAt, spellOf, type DuelFighter, type DuelRun, type DuelSpell } from "../../../server/layer/duel-game.mjs";
import { officialModel } from "../official-models";

/** Thousandths of a pace to units of the scene. */
const M = 0.001;
export const SIDE_COLOUR = ["#35e6ff", "#fa34f3"] as const;
export const SPELL_COLOUR: Record<DuelSpell, string> = { shuriken: "#dff6ff", smoke: "#8b86a8", bolt: "#7df9ff", hex: "#c06bff" };
const PILLARS = ["#b45cff", "#ff5d73", "#35e6ff", "#7dffb0"];

/** Where everything stood one tick ago, so a frame between two ticks can be drawn between them. */
export type DuelPast = { x: [number, number]; z: [number, number]; shots: Map<number, [number, number]> };
export const pastOf = (run: DuelRun): DuelPast => ({
  x: [run.fighters[0].x, run.fighters[1].x], z: [run.fighters[0].z, run.fighters[1].z],
  shots: new Map(run.shots.map((shot) => [shot.id, [shot.x, shot.z]])),
});

/** `blade` is how the weapon is held: 0 upright, a quarter turn pointing at the rival, below zero drawn back over the shoulder. */
type Pose = { lean: number; lift: number; squash: number; roll: number; armL: number; armR: number; raise: number; fade: number; blade: number };
type Puppet = {
  group: THREE.Group; tilt: THREE.Group; body: THREE.Group; fallback: THREE.Group; shield: THREE.Group; orb: THREE.Mesh; glow: THREE.Mesh; pillar: THREE.Mesh; daze: THREE.Mesh;
  hand: THREE.Group; blade: THREE.Group; staff: THREE.Group; gem: THREE.Mesh; slash: THREE.Mesh; streak: THREE.Mesh; slashAt: number;
  /** Which of its sides the view stands on (-1 or 1, eased): the face turns that way and the weapon is carried there. */
  side: number;
  mats: { material: THREE.MeshStandardMaterial; blend: boolean; opacity: number }[]; arms: { node: THREE.Object3D; rest: THREE.Euler }[]; pose: Pose; flash: number; spin: number;
  /** What the gotchi was doing a frame ago, and what it did before it began to recover. */
  was: string; from: string;
  dispose: () => void;
};
/** How far a gotchi turns its face from its rival toward the view, so that both faces are seen. */
const FACE = 0.8;
const wrap = (angle: number) => angle - Math.round(angle / (Math.PI * 2)) * Math.PI * 2;
type Spark = { mesh: THREE.Mesh; born: number; life: number; grow: number };

export type DuelScene = {
  /** Fits the picture to its canvas. `low` is the height at the foot of the canvas that the controls cover: the yard is lifted to clear it. */
  resize: (low?: number) => void;
  /** Draws one frame: `mix` is how far the picture stands between the last tick and the next. */
  draw: (run: DuelRun, past: DuelPast, mix: number, now: number, live: boolean) => void;
  /** A gotchi was hurt: it flashes, and a heavy blow shakes the view. */
  struck: (who: number, harm: number, now: number) => void;
  /** A ring of light on the floor (a guard that held, a bomb that burst). */
  ring: (x: number, z: number, colour: string, size: number, now: number) => void;
  /** Words that rise from a gotchi (harm taken, "Blocked", "Counter"). */
  say: (who: number, text: string, colour: string, big?: boolean) => void;
  /** The round is decided: the loser sinks, the winner cheers. `null` clears the yard for the next round. */
  decide: (winner: number | null, now: number) => void;
  /**
   * The step the player's gotchi takes for a push across the screen (`sx` to the right, `sy` up the screen): one of the
   * eight ways the engine knows, counted from the rival, or 0 for none. `last` is the step being taken now; it is kept
   * until the push clearly points another way, so a hand held still does not flicker between two steps.
   */
  steer: (run: DuelRun, sx: number, sy: number, last: number) => number;
  dispose: () => void;
};

function floorTexture() {
  const size = 256, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!, half = size / 2;
  // Pixel flagstones in rings, the way the Citaadel yards are laid.
  for (let y = 0; y < size; y += 4) for (let x = 0; x < size; x += 4) {
    const dx = x + 2 - half, dy = y + 2 - half, r = Math.sqrt(dx * dx + dy * dy), band = Math.floor(r / 14);
    const turn = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * (6 + band * 5) + (band % 2) * 0.5);
    const joint = r % 14 < 2 || Math.abs((((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * (6 + band * 5) + (band % 2) * 0.5) % 1) < 0.06;
    const tone = 34 + ((band * 7 + turn * 13) % 5) * 5;
    ctx.fillStyle = joint ? "#150c33" : `rgb(${tone + 8} ${tone - 4} ${tone + 46})`;
    ctx.fillRect(x, y, 4, 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

const flat = (colour: string, opacity = 1, extra: Partial<THREE.MeshBasicMaterialParameters> = {}) =>
  new THREE.MeshBasicMaterial({ color: colour, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, ...extra });

export function createDuelScene(canvas: HTMLCanvasElement, overlay: HTMLElement, calm: boolean): DuelScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  scene.background = new THREE.Color("#120a2c");
  scene.fog = new THREE.Fog("#120a2c", 26, 60);
  scene.add(new THREE.HemisphereLight(0xd9ccff, 0x2a2040, 2.1));
  const moon = new THREE.DirectionalLight(0xfff1dc, 1.5);
  moon.position.set(4, 9, 3);
  scene.add(moon);
  const owned: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(thing: T) => { owned.push(thing); return thing; };
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(keep(geometry), keep(material));
    parent.add(m);
    return m;
  };

  // The floor, the rift around it and the pillars that carry the four lights of Alchemica.
  const stone = mesh(new THREE.CircleGeometry(DUEL.floor * M + 0.5, 64), new THREE.MeshLambertMaterial({ map: keep(floorTexture()) }));
  stone.rotation.x = -Math.PI / 2;
  const rift = mesh(new THREE.CircleGeometry(60, 48), flat("#2a0f52"));
  rift.rotation.x = -Math.PI / 2;
  rift.position.y = -0.4;
  const rim = mesh(new THREE.CylinderGeometry(DUEL.floor * M + 0.5, DUEL.floor * M + 0.2, 0.4, 64, 1, true), new THREE.MeshLambertMaterial({ color: "#3a2a78" }));
  rim.position.y = -0.2;
  // A pillar that would stand between the view and the gotchis sinks into the rift until the view has passed.
  const pillars: THREE.Group[] = [];
  for (let n = 0; n < 12; n++) {
    const angle = (n / 12) * Math.PI * 2, r = DUEL.floor * M + 2.2, tall = 2.6 + (n % 3) * 0.9, post = new THREE.Group();
    post.position.set(Math.cos(angle) * r, -0.4, Math.sin(angle) * r);
    scene.add(post);
    pillars.push(post);
    mesh(new THREE.BoxGeometry(0.9, tall, 0.9), new THREE.MeshLambertMaterial({ color: "#2c1f63" }), post).position.y = tall / 2;
    mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), flat(PILLARS[n % 4]), post).position.y = tall + 0.35;
  }
  const stars = new THREE.Points(keep(new THREE.BufferGeometry()), keep(new THREE.PointsMaterial({ color: "#cdbdff", size: 0.22, fog: false })));
  {
    const spots: number[] = [];
    for (let n = 0; n < 140; n++) { const a = n * 2.399, h = 6 + ((n * 37) % 23); spots.push(Math.cos(a) * 46, h, Math.sin(a) * 46); }
    stars.geometry.setAttribute("position", new THREE.Float32BufferAttribute(spots, 3));
  }
  scene.add(stars);
  // The safe ring: a bright line, and a haze over everything outside it.
  const line = mesh(new THREE.RingGeometry(0.985, 1, 96), flat("#7dffb0", 0.95, { side: THREE.DoubleSide }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.03;
  const haze = mesh(new THREE.RingGeometry(1, 6, 96), flat("#ff3d9a", 0.2, { side: THREE.DoubleSide }));
  haze.rotation.x = -Math.PI / 2;
  haze.position.y = 0.02;

  const makePuppet = (who: number): Puppet => {
    // The group stands on the floor and looks at the rival; `tilt` leans, hops and spins; the body inside it shows its face to the view.
    const group = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(), fallback = new THREE.Group(), colour = SIDE_COLOUR[who], side = who ? 1 : -1;
    scene.add(group);
    group.add(tilt);
    tilt.add(body);
    body.add(fallback);
    // A plain ghost stands in until the official model has loaded (or if it cannot be).
    const white = keep(new THREE.MeshLambertMaterial({ color: who ? "#e2ccff" : "#fffbff" })), dark = keep(flat("#5f2ea0"));
    const part = (w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number) => { const m = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), material); m.position.set(x, y, z); fallback.add(m); };
    part(0.94, 0.9, 0.54, white, 0, 1.04, 0); part(0.7, 0.27, 0.46, white, 0, 1.61, 0); part(0.44, 0.14, 0.36, white, 0, 1.81, 0);
    for (const x of [-0.34, 0, 0.34]) part(0.22, 0.2, 0.45, white, x, 0.51, 0);
    for (const x of [-0.22, 0.22]) part(0.15, 0.22, 0.04, dark, x, 1.32, 0.29);
    const disc = mesh(new THREE.RingGeometry(0.5, 0.62, 32), flat(colour, 0.9, { side: THREE.DoubleSide }), group);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.04;
    const shadow = mesh(new THREE.CircleGeometry(0.5, 24), flat("#090418", 0.45), group);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.035;
    // The guard: half a dome of light between the gotchi and its rival.
    const shield = new THREE.Group();
    group.add(shield);
    shield.position.set(0, 1.0, 0.1);
    mesh(new THREE.SphereGeometry(1.08, 20, 12, 0, Math.PI), flat(colour, 0.2, { side: THREE.DoubleSide }), shield);
    mesh(new THREE.SphereGeometry(1.09, 8, 5, 0, Math.PI), flat("#ffffff", 0.5, { wireframe: true }), shield);
    // The weapon is carried on the side of the view: a blade for the Ninja, a staff for the Mage.
    const hand = new THREE.Group(), blade = new THREE.Group(), staff = new THREE.Group();
    tilt.add(hand);
    hand.position.set(side * 0.46, 0.8, 0.6);
    hand.add(blade, staff);
    const piece = (parent: THREE.Object3D, w: number, h: number, d: number, tint: string, y: number) => { const m = mesh(new THREE.BoxGeometry(w, h, d), flat(tint), parent); m.position.y = y; return m; };
    piece(blade, 0.06, 0.92, 0.15, "#eafaff", 0.56); piece(blade, 0.07, 0.2, 0.09, "#b8e9ff", 1.08); piece(blade, 0.12, 0.06, 0.3, "#ffd35a", 0.08); piece(blade, 0.08, 0.24, 0.08, "#3a2a78", -0.07);
    piece(staff, 0.08, 1.5, 0.08, "#8a5cf0", 0.4); piece(staff, 0.2, 0.08, 0.2, "#ffd35a", 1.16);
    const gem = mesh(new THREE.OctahedronGeometry(0.17), flat("#7df9ff"), staff);
    gem.position.y = 1.36;
    const slash = mesh(new THREE.RingGeometry(0.72, 1.3, 20, 1, -1.0, 2.3), flat("#ffffff", 0.9, { side: THREE.DoubleSide }), group);
    slash.rotation.y = -Math.PI / 2;
    slash.position.set(side * 0.35, 1.0, 0.45);
    slash.visible = false;
    const streak = mesh(new THREE.BoxGeometry(0.55, 0.8, 2.6), flat(colour, 0.3), group);
    streak.position.set(0, 0.95, -1.5);
    streak.visible = false;
    const orb = mesh(new THREE.SphereGeometry(0.2, 12, 8), flat("#ffffff"), group);
    orb.position.set(0, 1.25, 0.62);
    const glow = mesh(new THREE.RingGeometry(0.62, 0.95, 32), flat("#ffd35a", 0.7, { side: THREE.DoubleSide }), group);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.05;
    const pillar = mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.4, 20, 1, true), flat(colour, 0.22, { side: THREE.DoubleSide }), group);
    pillar.position.y = 1.7;
    const daze = mesh(new THREE.TorusGeometry(0.34, 0.045, 6, 14), flat("#ffd35a"), group);
    daze.rotation.x = Math.PI / 2;
    daze.position.y = 2.05;
    const puppet: Puppet = {
      group, tilt, body, fallback, shield, orb, glow, pillar, daze, hand, blade, staff, gem, slash, streak, slashAt: -1e9, side, mats: [], arms: [], flash: 0, spin: 0, was: "idle", from: "idle",
      pose: { lean: 0, lift: 0, squash: 1, roll: 0, armL: 0, armR: 0, raise: 0, fade: 1, blade: 0.4 },
      dispose: () => {},
    };
    const model = officialModel(body, "starter", 1.53, {
      floor: 0.3,
      onReady(node) {
        fallback.visible = false;
        // The template's materials are shared with the world's gotchis: this duel tints and fades copies of its own.
        node.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const own = (child.material as THREE.MeshStandardMaterial).clone();
          if (who && own.name === "AavegotchiBody") own.color.multiply(new THREE.Color("#d9b8ff"));
          child.material = own;
          // Eyes, mouth and cheeks are painted on with blending: they must stay blended or the body hides them.
          puppet.mats.push({ material: own, blend: own.transparent, opacity: own.opacity });
        });
        for (const name of ["UpperArm_L", "UpperArm_R"]) { const arm = node.getObjectByName(name); if (arm) puppet.arms.push({ node: arm, rest: arm.rotation.clone() }); }
      },
    });
    puppet.dispose = () => { model.dispose(); puppet.mats.forEach(({ material }) => material.dispose()); };
    return puppet;
  };
  const puppets = [makePuppet(0), makePuppet(1)];

  // Spells in the air: one small shape for every kind, made when first seen and dropped when the spell is gone.
  const shots = new Map<number, { node: THREE.Object3D; mark?: THREE.Mesh }>();
  const starShape = keep(new THREE.BoxGeometry(0.5, 0.05, 0.14)), ballShape = keep(new THREE.SphereGeometry(0.24, 12, 8)), markShape = keep(new THREE.RingGeometry(0.9, 1, 40));
  const shotMats = Object.fromEntries((Object.keys(SPELLS) as DuelSpell[]).map((kind) => [kind, keep(flat(SPELL_COLOUR[kind]))])) as unknown as Record<DuelSpell, THREE.Material>;
  const markMat = keep(flat("#ffd35a", 0.8, { side: THREE.DoubleSide }));
  const waves = new Map<number, THREE.Mesh>(), waveShape = keep(new THREE.CylinderGeometry(1, 1, 1.1, 64, 1, true)), waveMat = keep(flat("#7df9ff", 0.42, { side: THREE.DoubleSide }));
  const sparks: Spark[] = [], sparkShape = keep(new THREE.RingGeometry(0.8, 1, 32));

  const view = { angle: 0, reach: 9, x: 0, z: 0, set: false, shake: 0 };
  // Everything that eases does so by the clock, not by the frame, so a slow phone and a fast screen show the same motion.
  let drawn = 0, dt = 16;
  const ease = (ms: number) => 1 - Math.exp(-dt / ms);
  const spot = new THREE.Vector3();
  let decided: number | null = null, decidedAt = 0;

  const resize = (low = 0) => {
    const box = canvas.getBoundingClientRect(), wide = Math.max(1, box.width), tall = Math.max(1, box.height);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(wide, tall, false);
    camera.aspect = wide / tall;
    // The middle of the picture is moved up by half of what the controls cover, so the gotchis stand in the free part.
    if (low > 0) camera.setViewOffset(wide, tall, 0, Math.min(low, tall * 0.6) / 2, wide, tall); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };

  /** The stance a gotchi takes for what it is doing; the drawn pose eases toward it. */
  const stanceOf = (me: DuelFighter, mix: number, now: number, moving: boolean, from: string): Pose => {
    const t = me.t + mix, bob = Math.sin(now / (moving ? 90 : 320)) * (moving ? 0.05 : 0.03);
    const pose: Pose = { lean: moving ? 0.1 : 0, lift: bob, squash: 1, roll: 0, armL: 0, armR: 0, raise: 0, fade: 1, blade: me.cls === "mage" ? 0.12 : 0.42 };
    switch (me.state) {
      case "wind": { const k = Math.min(1, t / MOVE.strikeWind); pose.lean = -0.16 * k; pose.armR = 1.1 * k; pose.roll = -0.1 * k; pose.blade = -1.15 * k; break; }
      case "charge": { const ripe = me.t >= MOVE.chargeReady; pose.lean = -0.24; pose.squash = 0.86; pose.armR = 1.4; pose.armL = 0.8; pose.lift = ripe ? Math.sin(now / 28) * 0.025 : 0; pose.blade = -1.5 + (ripe ? Math.sin(now / 24) * 0.08 : 0); break; }
      case "lunge": { const off = me.t > MOVE.lungeLift; pose.lean = off ? 0.62 : -0.34; pose.armR = -1.5; pose.armL = -1.2; pose.squash = off ? 1.08 : 0.8; pose.blade = off ? 1.05 : -1.5; break; }
      case "block": pose.lean = -0.06; pose.squash = 0.95; pose.raise = 1; pose.blade = 0.05; break;
      case "dash": pose.squash = 0.9; pose.lean = 0.3; pose.fade = 0.4; pose.blade = 1.2; break;
      case "cast": { const k = Math.min(1, t / Math.max(1, spellOf(me).cast)); pose.raise = 0.7 + 0.3 * k; pose.lift = 0.08 * k; pose.lean = -0.08; pose.blade = -0.5 * k; break; }
      case "ult": { const k = Math.min(1, t / ULTS[CLASSES[me.cls].ult].cast); pose.lift = 0.5 * k; pose.raise = 1; pose.armL = -0.6; pose.armR = -0.6; pose.blade = -0.35; break; }
      case "spin": pose.lift = 0.2; pose.armL = -1.3; pose.armR = -1.3; pose.blade = 1.57; break;
      case "stun": pose.lean = -0.3; pose.roll = Math.sin(now / 70) * 0.14; pose.squash = 0.94; pose.blade = 2.3; break;
      // What a gotchi recovers from is still seen in it: a strike has swung through, a spell has left the hand.
      case "recover": pose.lean = from === "wind" || from === "lunge" ? 0.26 : 0.08; pose.armR = -1.2; pose.blade = from === "wind" ? 2.15 : from === "lunge" ? 1.45 : from === "cast" || from === "ult" ? 1.2 : 0.8; break;
    }
    return pose;
  };

  const draw: DuelScene["draw"] = (run, past, mix, now, live) => {
    dt = Math.min(120, Math.max(1, now - drawn));
    drawn = now;
    const [a, b] = run.fighters, at = [0, 1].map((i) => {
      const me = run.fighters[i];
      // A blow that throws a gotchi far is shown as a throw, not as a glide: only short steps are drawn between ticks.
      const far = Math.abs(me.x - past.x[i]) + Math.abs(me.z - past.z[i]) > 2500;
      return far ? [me.x * M, me.z * M] : [(past.x[i] + (me.x - past.x[i]) * mix) * M, (past.z[i] + (me.z - past.z[i]) * mix) * M];
    });
    const dx = at[1][0] - at[0][0], dz = at[1][1] - at[0][1], gap = Math.sqrt(dx * dx + dz * dz) || 1;

    // The view stands beside the two and turns with them. A round begins with the player on the left; when one gotchi
    // slips past the other they simply change sides on the screen, the yard does not swing round.
    const want = Math.atan2(dz, dx), half = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const reach = Math.max(5.6, (gap / 2 + 1.7) / half);
    if (!view.set) { view.set = true; view.angle = want; view.reach = reach; view.x = (at[0][0] + at[1][0]) / 2; view.z = (at[0][1] + at[1][1]) / 2; }
    let turn = wrap(want - view.angle);
    if (Math.abs(turn) > Math.PI / 2) turn -= Math.sign(turn) * Math.PI;
    view.angle = wrap(view.angle + turn * ease(130));
    // The view draws back at once when the two part, and comes closer at leisure.
    view.reach += (reach - view.reach) * ease(reach > view.reach ? 60 : 220);
    view.x += ((at[0][0] + at[1][0]) / 2 - view.x) * ease(75);
    view.z += ((at[0][1] + at[1][1]) / 2 - view.z) * ease(75);
    const ax = Math.cos(view.angle), az = Math.sin(view.angle), shake = !calm && now < view.shake ? (Math.sin(now / 13) * (view.shake - now)) / 2600 : 0;
    camera.position.set(view.x - az * view.reach + shake, view.reach * 0.2 + 1.2, view.z + ax * view.reach);
    camera.lookAt(view.x, 1.05, view.z);
    for (const post of pillars) {
      const near = (post.position.x - view.x) * -az + (post.position.z - view.z) * ax > 1.5;
      post.scale.y += ((near ? 0 : 1) - post.scale.y) * ease(90);
      post.visible = post.scale.y > 0.02;
    }

    const ring = ringAt(run.clock) * M, closing = run.clock > DUEL.ringHold && run.clock < DUEL.ringClosed;
    line.scale.setScalar(ring);
    haze.scale.setScalar(ring);
    (line.material as THREE.MeshBasicMaterial).color.set(closing ? "#ffd35a" : run.clock >= DUEL.ringClosed ? "#ff5d73" : "#7dffb0");
    (haze.material as THREE.MeshBasicMaterial).opacity = 0.18 + (calm ? 0 : Math.sin(now / 400) * 0.05);

    puppets.forEach((puppet, i) => {
      const me = run.fighters[i], other = at[1 - i], [x, z] = at[i], moving = live && (Math.abs(me.x - past.x[i]) + Math.abs(me.z - past.z[i]) > 30);
      const look = Math.atan2(other[0] - x, other[1] - z), seen = wrap(Math.atan2(camera.position.x - x, camera.position.z - z) - look);
      puppet.group.position.set(x, 0, z);
      puppet.group.rotation.y = look;
      puppet.side += ((seen < 0 ? -1 : 1) - puppet.side) * ease(60);
      if (me.state !== puppet.was) {
        // A strike that has just swung leaves a white arc in the air.
        if (puppet.was === "wind" && (me.state === "recover" || me.state === "stun")) puppet.slashAt = now;
        if (me.state === "recover") puppet.from = puppet.was;
        puppet.was = me.state;
      }
      const goal = stanceOf(me, mix, now, moving, puppet.from), pose = puppet.pose, quick = ease(me.state === "recover" || me.state === "lunge" || me.state === "stun" ? 20 : 48);
      if (decided !== null) {
        // The round is over: the fallen gotchi sinks back, the other hops for joy.
        const since = Math.min(1, (now - decidedAt) / 500);
        Object.assign(goal, i === decided ? { lean: 0, lift: Math.abs(Math.sin(now / 160)) * 0.35, armL: -1.4, armR: -1.4, raise: 0, squash: 1, roll: 0, fade: 1, blade: -0.5 } : { lean: -1.35 * since, lift: -0.25 * since, squash: 1, roll: 0, raise: 0, fade: 1 - since * 0.45, blade: 2.6 });
      }
      for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] += (goal[key] - pose[key]) * quick;
      puppet.spin = me.state === "spin" ? puppet.spin + dt * 0.04 : puppet.spin * (1 - ease(33));
      puppet.tilt.rotation.set(pose.lean, puppet.spin, 0);
      puppet.tilt.position.y = pose.lift;
      puppet.tilt.scale.set(1 + (1 - pose.squash) * 0.6, pose.squash, 1 + (1 - pose.squash) * 0.6);
      puppet.body.rotation.set(0, puppet.side * FACE * (decided !== null && i !== decided ? 0.3 : 1), pose.roll);
      puppet.hand.position.x = puppet.side * 0.46;
      puppet.slash.position.x = puppet.side * 0.35;
      puppet.hand.rotation.x = pose.blade;
      puppet.blade.visible = me.cls === "ninja";
      puppet.staff.visible = me.cls === "mage";
      (puppet.gem.material as THREE.MeshBasicMaterial).color.set(SPELL_COLOUR[me.spell]);
      puppet.gem.rotation.y = now / 400;
      const cut = (now - puppet.slashAt) / 170;
      puppet.slash.visible = cut >= 0 && cut < 1;
      if (puppet.slash.visible) { puppet.slash.scale.setScalar(0.85 + cut * 0.3); (puppet.slash.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - cut); }
      puppet.streak.visible = me.state === "lunge" && me.t > MOVE.lungeLift;
      // The model's upper arms turn about their own long axis: forward and back is x, the raise for a guard is added to it.
      puppet.arms.forEach((arm, n) => {
        const swing = n ? pose.armR : pose.armL, side = n ? -1 : 1;
        arm.node.rotation.set(arm.rest.x + swing - pose.raise * 0.9, arm.rest.y, arm.rest.z + side * pose.raise * 0.5);
      });
      const hurt = now < puppet.flash, slow = run.tick < me.slowUntil, weak = run.tick < me.weakUntil, bleed = run.tick < me.bleedUntil;
      for (const { material, blend, opacity } of puppet.mats) {
        const sheer = blend || pose.fade < 0.98;
        if (material.transparent !== sheer) { material.transparent = sheer; material.needsUpdate = true; }
        material.opacity = opacity * pose.fade;
        material.emissive.set(hurt ? "#ff2e5c" : slow ? "#30506e" : weak ? "#5a2a80" : bleed ? "#5e1020" : "#000000");
        material.emissiveIntensity = hurt ? 0.9 : 0.5;
      }
      puppet.shield.visible = me.state === "block";
      puppet.shield.rotation.z = Math.sin(now / 300) * 0.12;
      const casting = me.state === "cast";
      puppet.orb.visible = casting;
      if (casting) { puppet.orb.scale.setScalar(0.4 + Math.min(1, (me.t + mix) / Math.max(1, spellOf(me).cast)) * 1.1); (puppet.orb.material as THREE.MeshBasicMaterial).color.set(SPELL_COLOUR[me.spell]); }
      const charging = me.state === "charge" || (me.state === "lunge" && me.t <= MOVE.lungeLift), ripe = me.state === "lunge" || me.t >= MOVE.chargeReady;
      puppet.glow.visible = charging;
      if (charging) {
        puppet.glow.scale.setScalar(ripe ? 1.25 + Math.sin(now / 40) * 0.12 : 0.5 + Math.min(1, me.t / MOVE.chargeReady) * 0.6);
        (puppet.glow.material as THREE.MeshBasicMaterial).color.set(ripe ? "#ffffff" : "#ffd35a");
      }
      puppet.pillar.visible = me.state === "ult";
      puppet.pillar.rotation.y = now / 300;
      puppet.daze.visible = me.state === "stun";
      puppet.daze.rotation.z = now / 120;
    });

    // Spells in the air.
    const seen = new Set<number>();
    for (const shot of run.shots) {
      seen.add(shot.id);
      let view3 = shots.get(shot.id);
      if (!view3) {
        const node = shot.kind === "shuriken" ? new THREE.Group() : new THREE.Mesh(ballShape, shotMats[shot.kind]);
        if (shot.kind === "shuriken") for (const turn of [0, Math.PI / 2]) { const blade = new THREE.Mesh(starShape, shotMats.shuriken); blade.rotation.y = turn; node.add(blade); }
        scene.add(node);
        view3 = { node };
        if (shot.toX !== undefined) { view3.mark = new THREE.Mesh(markShape, markMat); view3.mark.rotation.x = -Math.PI / 2; view3.mark.position.set(shot.toX * M, 0.05, shot.toZ! * M); view3.mark.scale.setScalar(SPELLS.smoke.radius * M); scene.add(view3.mark); }
        shots.set(shot.id, view3);
      }
      if (shot.toX !== undefined && shot.fromX !== undefined) {
        // A lobbed bomb rides an arc from the hand to the place it was thrown at.
        const k = 1 - (shot.left - mix) / SPELLS.smoke.lob!;
        view3.node.position.set((shot.fromX + (shot.toX - shot.fromX) * k) * M, 1.2 + Math.sin(Math.PI * k) * 2.2 - k * 1.1, (shot.fromZ! + (shot.toZ! - shot.fromZ!) * k) * M);
      } else {
        const was = past.shots.get(shot.id) ?? [shot.x, shot.z];
        view3.node.position.set((was[0] + (shot.x - was[0]) * mix) * M, 1.15, (was[1] + (shot.z - was[1]) * mix) * M);
        if (shot.kind === "shuriken") view3.node.rotation.y = now / 30;
        else view3.node.scale.setScalar(shot.kind === "hex" ? 1.5 + Math.sin(now / 90) * 0.25 : 1.1);
      }
    }
    for (const [id, view3] of shots) if (!seen.has(id)) { scene.remove(view3.node); if (view3.mark) scene.remove(view3.mark); shots.delete(id); }
    const rolling = new Set<number>();
    for (const wave of run.waves) {
      rolling.add(wave.id);
      let wall = waves.get(wave.id);
      if (!wall) { wall = new THREE.Mesh(waveShape, waveMat); scene.add(wall); waves.set(wave.id, wall); }
      const r = Math.max(0.05, (wave.r + MOVE.novaStep * mix) * M);
      wall.position.set(wave.x * M, 0.55, wave.z * M);
      wall.scale.set(r, 1, r);
    }
    for (const [id, wall] of waves) if (!rolling.has(id)) { scene.remove(wall); waves.delete(id); }
    for (let n = sparks.length - 1; n >= 0; n--) {
      const spark = sparks[n], k = (now - spark.born) / spark.life;
      if (k >= 1) { scene.remove(spark.mesh); (spark.mesh.material as THREE.Material).dispose(); sparks.splice(n, 1); continue; }
      spark.mesh.scale.setScalar(spark.grow * (0.3 + k * 0.7));
      (spark.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
    renderer.render(scene, camera);
  };

  return {
    resize, draw,
    struck(who, harm, now) {
      puppets[who].flash = now + 140;
      if (harm >= 12) view.shake = now + 260;
    },
    ring(x, z, colour, size, now) {
      const m = new THREE.Mesh(sparkShape, flat(colour, 0.9, { side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x * M, 0.07, z * M);
      scene.add(m);
      sparks.push({ mesh: m, born: now, life: 420, grow: size * M });
    },
    say(who, text, colour, big = false) {
      spot.set(puppets[who].group.position.x, 2.3, puppets[who].group.position.z).project(camera);
      const word = document.createElement("span");
      word.className = big ? "gvd-float gvd-harm" : "gvd-float";
      word.textContent = text;
      word.style.left = ((spot.x + 1) / 2) * 100 + "%";
      word.style.top = ((1 - spot.y) / 2) * 100 + "%";
      word.style.color = colour;
      overlay.append(word);
      word.addEventListener("animationend", () => word.remove(), { once: true });
      // If animations are switched off the word would stay for ever: clear it by the clock as well.
      setTimeout(() => word.remove(), 1200);
    },
    decide(winner, now) { decided = winner; decidedAt = now; if (winner === null) view.set = false; },
    steer(run, sx, sy, last) {
      if (!sx && !sy) return 0;
      const [a, b] = run.fighters, dx = b.x - a.x, dz = b.z - a.z, d = Math.sqrt(dx * dx + dz * dz) || 1, fx = dx / d, fz = dz / d;
      // The push in the yard: right on the screen runs along the view, up the screen runs into it.
      const ax = Math.cos(view.angle), az = Math.sin(view.angle), wx = sx * ax + sy * az, wz = sx * az - sy * ax;
      const way = Math.atan2(wx * fz - wz * fx, wx * fx + wz * fz);
      if (last && Math.abs(wrap(way - ((last - 1) * Math.PI) / 4)) < 0.62) return last;
      return ((((Math.round(way / (Math.PI / 4)) % 8) + 8) % 8) + 1);
    },
    dispose() {
      puppets.forEach((puppet) => puppet.dispose());
      for (const spark of sparks) (spark.mesh.material as THREE.Material).dispose();
      owned.forEach((thing) => thing.dispose());
      renderer.dispose();
      overlay.replaceChildren();
    },
  };
}
