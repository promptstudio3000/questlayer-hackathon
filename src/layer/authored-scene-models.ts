import * as THREE from "three";
import { nameTag, disposeSprite } from "./avatar";
import { officialModel } from "./official-models";
import type { Placement, Relic, Slot, Workshop } from "./workshop-types";
import { modelKey } from "./workshop-types";

export function authoredSceneModels(scene: THREE.Scene) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ink = new THREE.MeshLambertMaterial({ color: 0x49304d }),
    brass = new THREE.MeshLambertMaterial({ color: 0xe6b85e }),
    enamel = new THREE.MeshLambertMaterial({ color: 0x53b1a7 }),
    chalk = new THREE.MeshLambertMaterial({ color: 0xffebba });
  function block(
    g: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
  ) {
    const m = new THREE.Mesh(box, mat);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    g.add(m);
  }
  function build(slot: Slot, model: Relic, id: string, title = "") {
    const root = new THREE.Group();
    root.userData.workshop = id;
    scene.add(root);
    block(root, 0, 0.05, 0, 0.95, 0.1, 0.95, ink);
    let asset: ReturnType<typeof officialModel> | undefined;
    if (slot === "start") {
      // Painted wayfinder. The square spiral is inlaid on both faces.
      block(root, 0, 0.84, 0, 0.15, 1.6, 0.15, brass);
      block(root, 0, 1.5, 0, 0.97, 0.72, 0.19, ink);
      block(root, 0, 1.5, 0, 0.85, 0.6, 0.22, enamel);
      for (const side of [-1, 1]) {
        block(root, 0, 1.52, side * 0.125, 0.49, 0.09, 0.04, chalk);
        block(root, 0.18, 1.66, side * 0.125, 0.1, 0.23, 0.04, chalk);
        block(root, -0.18, 1.37, side * 0.125, 0.1, 0.25, 0.04, chalk);
      }
    } else
      asset = officialModel(
        root,
        model,
        model === "golden-altar" ? 1.6 : 1.42,
        { floor: 0.1 },
      );
    const tag =
      slot === "start" && title ? nameTag(title, "#ffe9a1", 30) : null;
    if (tag) {
      tag.position.y = 2.18;
      tag.scale.set(2.7, 0.62, 1);
      root.add(tag);
    }
    return {
      root,
      model,
      title,
      tag,
      dispose() {
        asset?.dispose();
        if (tag) disposeSprite(tag);
        root.removeFromParent();
      },
    };
  }
  const pennant = new THREE.Group();
  block(pennant, 0, 0.32, 0, 0.055, 0.64, 0.055, brass);
  block(pennant, 0.16, 0.54, 0, 0.34, 0.21, 0.065, chalk);
  block(pennant, 0.325, 0.58, 0, 0.085, 0.12, 0.065, brass);
  scene.add(pennant);
  pennant.visible = false;
  let target: string | null = null;
  const placed = new Map<string, ReturnType<typeof build>>();
  let ghost: ReturnType<typeof build> | null = null,
    selection: Placement | null = null;
  function setPreview(selected: Placement | null) {
    const changed =
      selected?.id !== selection?.id ||
      selected?.slot !== selection?.slot ||
      selected?.model !== selection?.model;
    selection = selected;
    if (changed) {
      ghost?.dispose();
      ghost = selected ? build(selected.slot, selected.model, "") : null;
      if (ghost)
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            block(
              ghost.root,
              sx * 0.52,
              0.06,
              sz * 0.61,
              0.22,
              0.1,
              0.07,
              chalk,
            );
            block(
              ghost.root,
              sx * 0.61,
              0.06,
              sz * 0.52,
              0.07,
              0.1,
              0.22,
              chalk,
            );
          }
    }
    if (ghost && selected)
      ghost.root.rotation.y = (selected.turn * Math.PI) / 2;
  }
  function set(data: Workshop) {
    const remaining = new Set(placed.keys());
    for (const q of data.scenes)
      for (const slot of ["start", "end"] as const) {
        const key = modelKey(q.id, slot),
          at = q[slot];
        remaining.delete(key);
        let obj = placed.get(key);
        if (obj && (obj.model !== q.model || obj.title !== q.title)) {
          obj.dispose();
          placed.delete(key);
          obj = undefined;
        }
        if (!obj) {
          obj = build(slot, q.model, key, q.title);
          placed.set(key, obj);
        }
        obj.root.position.set(at.x, at.y, at.z);
        obj.root.rotation.y = (at.turn * Math.PI) / 2;
      }
    for (const key of remaining) {
      placed.get(key)?.dispose();
      placed.delete(key);
    }
  }
  return {
    set,
    setPreview,
    setWaypoint(id: string | null) {
      target = id;
    },
    update(p: THREE.Vector3) {
      if (ghost)
        ghost.root.position.set(
          Math.floor(p.x) + 0.5,
          Math.round(p.y),
          Math.floor(p.z) + 0.5,
        );
      const marked = target ? placed.get(target)?.root : null;
      pennant.visible =
        !!marked && p.distanceToSquared(marked.position) < 95 ** 2;
      if (pennant.visible && marked)
        pennant.position.copy(marked.position).y += 2.2;
      for (const { root, tag } of placed.values()) {
        const distance = p.distanceToSquared(root.position);
        root.visible = distance < 120 * 120;
        if (tag) tag.visible = distance < 14 * 14;
      }
    },
    pick(ray: THREE.Raycaster, reach: number) {
      for (const hit of ray.intersectObjects(
        [...placed.values()].map((o) => o.root).filter((r) => r.visible),
        true,
      )) {
        if (hit.distance > reach + 0.04) break;
        for (let n: THREE.Object3D | null = hit.object; n; n = n.parent)
          if (n.userData.workshop) return n.userData.workshop as string;
      }
    },
    dispose() {
      pennant.removeFromParent();
      ghost?.dispose();
      for (const obj of placed.values()) obj.dispose();
      box.dispose();
      for (const m of [ink, brass, enamel, chalk]) m.dispose();
    },
  };
}
