import * as THREE from "three";

type Box = [number, number, number, number, number, number, number, number?];
type Batch = (group: THREE.Object3D, boxes: Box[]) => THREE.InstancedMesh;

// The station's repair can be read at a distance, even with reduced motion.
export function northSurveyModel(id: string, root: THREE.Group, batch: Batch) {
  const iron = 0x4c4861,
    copper = 0xb87753,
    cream = 0xf3d6a7,
    teal = 0x5bb7ac;
  const machine = new THREE.Group();
  const moving = new THREE.Group();
  const light = new THREE.Group();
  root.add(machine, light);
  machine.add(moving);
  const relay = id === "line-relay";
  const base: Box[] = [];
  if (relay) {
    machine.rotation.y = -0.32;
    base.push(
      [0, 0.18, 0, 3.4, 0.36, 2.6, iron],
      [0, 1.35, 0, 0.48, 2.5, 0.55, copper],
      [-0.68, 0.96, 0, 0.25, 1.92, 0.4, cream, -0.33],
      [0.68, 0.96, 0, 0.25, 1.92, 0.4, cream, 0.33],
      [0.82, 0.69, 0.56, 0.7, 0.76, 0.74, iron],
      [0.82, 1.13, 0.56, 0.65, 0.12, 0.72, copper],
    );
    moving.position.y = 2.1;
    const dish: Box[] = [
      [0, 0, 0, 2.9, 0.2, 0.42, copper],
      [0, 0.45, 0.25, 0.14, 1.0, 0.16, iron],
      [0, 1.03, 0.3, 0.32, 0.28, 0.28, teal],
    ];
    for (const side of [-1, 1]) {
      dish.push(
        [side * 0.85, 0.3, 0, 1.1, 0.22, 0.9, cream, side * 0.32],
        [side * 1.4, 0.61, 0, 0.56, 0.24, 0.92, cream, side * 0.64],
      );
    }
    batch(moving, dish);
    light.position.set(0.82, 1.27, 0.56);
    batch(light, [[0, 0, 0, 0.41, 0.16, 0.39, teal]]);
  } else {
    machine.rotation.y = 0.26;
    base.push(
      [0, 0.12, 0.2, 4.6, 0.24, 2.4, iron],
      [-1.6, 1.0, 0, 0.38, 2, 0.45, copper],
      [1.6, 1.0, 0, 0.38, 2, 0.45, copper],
      [0, 1.97, 0, 3.6, 0.32, 0.43, cream],
      [1.15, 1.14, 0.1, 0.6, 1.3, 0.29, teal],
      [-1.78, 2.23, 0, 0.18, 0.5, 0.19, iron],
    );
    moving.position.set(-0.52, 1.0, 0.56);
    const wheel: Box[] = [[0, 0, 0, 0.35, 0.35, 0.48, copper]];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      wheel.push(
        [Math.cos(a) * 0.49, Math.sin(a) * 0.49, 0, 0.92, 0.13, 0.22, cream, a],
        [
          Math.cos(a) * 0.94,
          Math.sin(a) * 0.94,
          0,
          0.29,
          0.52,
          0.67,
          copper,
          a,
        ],
      );
    }
    batch(moving, wheel);
    light.position.set(1.16, 0.42, 0.71);
    batch(light, [
      [-0.23, 0, 0, 0.2, 0.64, 0.24, teal],
      [0.08, 0.05, 0.12, 0.22, 0.78, 0.29, 0x98ddd4],
      [0.37, -0.08, 0.34, 0.2, 0.56, 0.27, teal],
    ]);
  }
  batch(machine, base);
  return (state: { complete?: boolean } | undefined, t: number) => {
    const repaired = !!state?.complete;
    light.visible = repaired;
    if (relay) moving.rotation.z = repaired ? 0.12 : -0.75;
    else moving.rotation.z = repaired ? 0.2 + t * 0.9 : -0.35;
  };
}
