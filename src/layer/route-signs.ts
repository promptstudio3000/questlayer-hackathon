import * as THREE from "three";
import { fieldRoute } from "./field-route";
import { fieldSites } from "../../server/layer/gotchiverse-world.mjs";
import { fieldText as ft } from "./field-text";

// The arms have two readable faces. Their tips point west to the merchant and south to the tide gate.
export function passageSigns(scene: THREE.Scene, avatar: THREE.Group) {
  const root = new THREE.Group(),
    box = new THREE.BoxGeometry(1, 1, 1),
    brass = new THREE.MeshLambertMaterial({ color: 0xb97837 }),
    dark = new THREE.MeshLambertMaterial({ color: 0x543346 }),
    glass = new THREE.MeshLambertMaterial({
      color: 0x71f1ec,
      emissive: 0x19a4ac,
      emissiveIntensity: 0.65,
    }),
    parchment = new THREE.MeshLambertMaterial({ color: 0xf9df99 }),
    unlit = new THREE.MeshLambertMaterial({ color: 0x425f78 });
  scene.add(root);
  function block(
    group: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
  ) {
    const m = new THREE.Mesh(box, material);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    group.add(m);
    return m;
  }
  const placards: THREE.Texture[] = [],
    faces: THREE.Material[] = [];
  const panel = new THREE.PlaneGeometry(3.15, 0.72);
  function pointingArm(
    label: string,
    kind: "market" | "ferry",
    yaw: number,
    height: number,
  ) {
    const arm = new THREE.Group();
    arm.position.set(14.45, height, 9.65);
    arm.rotation.y = yaw;
    root.add(arm);
    block(arm, 1.46, 0, 0, 3.1, 0.78, 0.19, brass);
    block(arm, 3.15, 0, 0, 0.52, 0.52, 0.17, brass).rotation.z = Math.PI / 4;
    for (const side of [-1, 1]) {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 64;
      const g = c.getContext("2d")!;
      g.fillStyle = kind === "market" ? "#622e55" : "#235264";
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#ffe8a7";
      g.fillRect(4, 5, 248, 3);
      g.fillRect(4, 56, 248, 3);
      if (kind === "market") {
        g.fillRect(13, 21, 30, 5);
        g.fillRect(17, 33, 4, 12);
        g.fillRect(36, 33, 4, 12);
        for (let k = 0; k < 3; k++) g.fillRect(13 + k * 10, 25, 5, 7);
      } else {
        g.beginPath();
        g.moveTo(13, 38);
        g.lineTo(44, 38);
        g.lineTo(36, 46);
        g.lineTo(20, 46);
        g.fill();
        g.fillRect(27, 16, 3, 21);
        g.beginPath();
        g.moveTo(31, 18);
        g.lineTo(41, 34);
        g.lineTo(31, 34);
        g.fill();
      }
      g.font = "bold 24px sans-serif";
      g.textBaseline = "middle";
      g.fillText(label, 53, 33, 194);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter;
      placards.push(t);
      const mat = new THREE.MeshBasicMaterial({ map: t });
      faces.push(mat);
      const face = new THREE.Mesh(panel, mat);
      face.position.set(1.46, 0, side * 0.104);
      if (side < 0) face.rotation.y = Math.PI;
      arm.add(face);
    }
  }
  block(root, 14.45, 16.45, 9.65, 0.3, 2.9, 0.31, dark);
  pointingArm(ft("Market").toUpperCase(), "market", Math.PI, 17.8);
  pointingArm(ft("Ferry").toUpperCase(), "ferry", -Math.PI / 2, 16.95);
  const lensShape = new THREE.CylinderGeometry(0.36, 0.36, 0.12, 8);
  function lensHolder(group: THREE.Group, scale: number) {
    const g = new THREE.Group();
    g.scale.setScalar(scale);
    group.add(g);
    const rim = new THREE.Mesh(lensShape, brass),
      face = new THREE.Mesh(lensShape, glass);
    rim.rotation.x = face.rotation.x = Math.PI / 2;
    rim.scale.setScalar(1.26);
    face.position.z = 0.09;
    g.add(rim, face);
    for (const x of [-0.27, 0.27])
      block(g, x, 0.25, 0.09, 0.12, 0.14, 0.07, parchment);
    return { g, face };
  }
  const display = lensHolder(root, 1.35);
  display.g.position.set(-13.3, 16.65, 1.1);
  const carried = lensHolder(avatar, 0.75);
  carried.g.position.set(0.42, 1.0, 0.4);
  const shipLamp = new THREE.Group();
  shipLamp.position.set(14.9, 15, 113.4);
  root.add(shipLamp);
  block(shipLamp, 0, 1.22, 0, 0.18, 2.44, 0.18, dark);
  block(shipLamp, 0, 2.5, 0, 0.85, 0.18, 0.45, brass);
  const lantern = lensHolder(shipLamp, 1);
  lantern.g.position.y = 2.08;
  lantern.g.rotation.y = Math.PI;
  const patch = new THREE.Group();
  root.add(patch);
  // Double chevron lies on the next street corner, pointing along the outgoing road.
  for (const z of [-0.52, 0.25])
    for (const side of [-1, 1]) {
      const m = block(patch, side * 0.38, 0, z, 0.22, 0.05, 1.1, parchment);
      m.rotation.y = -side * 0.8;
    }
  let waypoint: string | null = "market",
    lastX = Infinity,
    lastZ = Infinity;
  function stage(n: number) {
    display.g.visible = n === 0;
    carried.g.visible = n === 1;
    lantern.face.material = n >= 2 ? glass : unlit;
  }
  stage(0);
  function update(pos: THREE.Vector3) {
    root.visible = Math.abs(pos.x) < 140 && pos.z > -100 && pos.z < 235;
    if (!root.visible) return;
    if (Math.abs(pos.x - lastX) + Math.abs(pos.z - lastZ) < 0.45) return;
    lastX = pos.x;
    lastZ = pos.z;
    const target = fieldSites(0, false).find((p) => p.id === waypoint);
    if (!target) {
      patch.visible = false;
      return;
    }
    const [bend, following] = fieldRoute(pos, target, false);
    patch.visible =
      !!following && Math.hypot(bend.x - pos.x, bend.z - pos.z) < 36;
    if (patch.visible) {
      patch.position.set(bend.x, 15.055, bend.z);
      patch.rotation.y = Math.atan2(following.x - bend.x, following.z - bend.z);
    }
  }
  return {
    stage,
    update,
    track(id: string | null) {
      waypoint = id;
      lastX = Infinity;
    },
    dispose() {
      root.removeFromParent();
      carried.g.removeFromParent();
      for (const a of [
        box,
        panel,
        lensShape,
        brass,
        dark,
        glass,
        parchment,
        unlit,
        ...placards,
        ...faces,
      ])
        a.dispose();
    },
  };
}
