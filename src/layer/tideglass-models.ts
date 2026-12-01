import * as THREE from "three";
import { pumpLines } from "../../server/layer/tideglass.mjs";

type Box = [number, number, number, number, number, number, number, number?];
type Batch = (
  parent: THREE.Object3D,
  id: string,
  boxes: Box[],
) => THREE.InstancedMesh;
const ink = 0x413346,
  bronze = 0x99734d,
  gold = 0xf4c679,
  silver = 0xe7e1ca,
  teal = 0x52797a;

export function shiftBoard(root: THREE.Group, batch: Batch) {
  const boxes: Box[] = [];
  // The foreman's shift tally is beside the opening, leaving the service aisle clear.
  for (const z of [-3.8, -1.6])
    boxes.push([-0.5, 1.03, z, 0.2, 2.02, 0.2, bronze]);
  boxes.push(
    [-0.5, 1.93, -2.7, 0.34, 1.46, 2.58, ink],
    [-0.5, 2.73, -2.7, 0.58, 0.16, 2.8, gold],
  );
  // A two-sided blue enamel pump sign is readable above the wall from Canal Walk.
  boxes.push(
    [-0.5, 3.45, -3.79, 0.19, 1.7, 0.21, bronze],
    [-0.5, 4.28, -2.92, 0.24, 0.16, 1.88, gold],
    [-0.5, 3.8, -2.63, 0.23, 1.12, 1.25, ink],
    [-0.5, 3.8, -2.63, 0.26, 0.94, 1.08, 0x256e79],
  );
  for (const side of [-1, 1]) {
    const face = -0.5 + side * 0.145;
    for (const [dy, w] of [
      [0.3, 0.12],
      [0.15, 0.3],
      [0, 0.48],
      [-0.15, 0.53],
      [-0.27, 0.31],
    ])
      boxes.push([face, 3.8 + dy, -2.63, 0.08, 0.15, w, 0xb4f6df]);
    for (const [i, line] of pumpLines.entries()) {
      const z = -3.44 + i * 0.48,
        x = -0.5 + side * 0.19;
      boxes.push([x, 1.95, z, 0.055, 0.94, 0.35, teal]);
      boxes.push([
        x + side * 0.045,
        line.broken ? 1.59 : 1.89,
        z,
        0.06,
        line.broken ? 0.13 : 0.67,
        0.27,
        line.color,
      ]);
      boxes.push([x + side * 0.07, 2.48, z, 0.07, 0.09, 0.3, silver]);
    }
  }
  batch(root, "tideglass-works", boxes);
}

export function tideglassLine(id: string, root: THREE.Group, batch: Batch) {
  const line = pumpLines.find((p) => p.id === id)!;
  const tank = line.tankX - line.x,
    pump = line.pumpX - line.x,
    col = line.color;
  const p = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    angle = 0,
  ): Box => [x, y, z, w, h, d, color, angle];
  const staticParts: Box[] = [];
  // Put each feed under a grate where it crosses the service walk. Its coloured
  // sight strip leads the eye from the working piston to the two brass flanges.
  const outlet = pump + 1.93,
    end = -1.25;
  staticParts.push(
    p((outlet + end) / 2, 0.16, 0, end - outlet, 0.22, 0.44, bronze),
    p((outlet + end) / 2, 0.282, 0, end - outlet, 0.035, 0.18, col),
    p(-1.23, 0.52, 0, 0.47, 0.73, 0.48, bronze),
    p(1.24, 0.52, 0, 0.47, 0.73, 0.48, bronze),
    p(1.91, 0.17, 0, 1.46, 0.28, 0.49, bronze),
  );
  for (const x of [-4.3, -3.8, -3.3, -2.8])
    staticParts.push(p(x, 0.315, 0, 0.13, 0.09, 0.68, silver));
  // Brass flanges, open sight glass, guide rails and a service elbow above the two buried segments.
  for (const x of [-1.25, 1.25])
    staticParts.push(
      p(x, 0.33, 0, 0.56, 0.66, 0.52, ink),
      p(x, 0.84, 0, 0.81, 0.56, 0.65, bronze),
    );
  staticParts.push(
    p(-0.67, 0.87, 0, 0.24, 0.84, 0.82, gold),
    p(0.67, 0.87, 0, 0.24, 0.84, 0.82, gold),
  );
  for (const x of [-0.6, 0.6])
    staticParts.push(p(x, 0.87, 0.26, 0.1, 0.37, 0.38, ink));
  for (const x of [tank - 0.49, tank + 0.49])
    staticParts.push(p(x, 1.62, 1.99, 0.15, 2.58, 0.2, bronze));
  staticParts.push(
    p(tank, 1.62, 1.93, 0.9, 2.43, 0.19, ink),
    p(tank, 3.03, 1.99, 1.18, 0.18, 0.34, gold),
    p(tank, 0.24, 2, 1.18, 0.2, 0.34, bronze),
    p(pump + 1.94, 1.82, 0.34, 0.52, 0.26, 0.72, ink),
  );
  for (let i = 0; i < line.marks; i++)
    staticParts.push(
      p(tank - 0.27 + i * 0.18, 3.03, 2.2, 0.09, 0.14, 0.06, ink),
    );
  for (let i = 0; i < 5; i++)
    staticParts.push(
      p(tank + 0.36, 0.51 + i * 0.49, 2.06, 0.22, 0.055, 0.1, silver),
    );
  batch(root, id, staticParts);
  const sleeve = new THREE.Group();
  root.add(sleeve);
  batch(sleeve, id, [
    p(0, 0, 0, 1.26, 0.52, 0.56, teal),
    p(-0.34, 0, 0, 0.16, 0.62, 0.65, gold),
    p(0.34, 0, 0, 0.16, 0.62, 0.65, gold),
  ]);
  const levelGroup = new THREE.Group();
  levelGroup.position.x = tank;
  root.add(levelGroup);
  batch(levelGroup, id, [
    p(0, 0, 0, 2.94, 0.1, 2.9, col),
    p(-0.45, 0.075, 0.28, 0.88, 0.044, 0.12, silver),
  ]);
  const float = new THREE.Group();
  float.position.set(tank, 0, 2.12);
  root.add(float);
  batch(float, id, [
    p(0, 0, 0, 0.69, 0.2, 0.22, silver),
    p(0, 0.15, 0, 0.4, 0.2, 0.24, col),
  ]);
  const spill = new THREE.Group();
  root.add(spill);
  batch(spill, id, [
    p(-0.32, 0.052, 0.62, 1.55, 0.08, 0.93, col),
    p(0.26, 0.051, 0.87, 0.75, 0.075, 0.53, col),
    p(-0.53, 0.11, 0.55, 0.26, 0.04, 0.2, silver),
  ]);
  const drops = new THREE.Group();
  root.add(drops);
  batch(drops, id, [
    p(-0.5, 0, 0.18, 0.22, 0.35, 0.19, col),
    p(-0.38, -0.22, 0.36, 0.16, 0.22, 0.14, col),
    p(-0.28, -0.39, 0.49, 0.13, 0.14, 0.12, silver),
  ]);
  const piston = new THREE.Group();
  piston.position.set(pump + 1.93, 0, 0);
  root.add(piston);
  batch(piston, id, [
    p(0, 0.92, 0.28, 0.3, 0.82, 0.38, silver),
    p(0, 0.5, 0.28, 0.67, 0.2, 0.64, col),
  ]);
  let fill = line.broken ? 0 : 1,
    last: number | undefined,
    wasFixed = false;
  return (st: { complete?: boolean } | undefined, t: number) => {
    const dry = line.broken && !st?.complete;
    // A loaded receipt immediately restores the scene. A live repair lifts the float in front of the player.
    if (dry) fill = 0;
    else if (t === 0 || last === undefined || !line.broken) fill = 1;
    else fill = Math.min(1, fill + Math.max(0, Math.min(0.35, t - last)) * 0.30);
    if (!dry && !wasFixed && last !== undefined && t !== 0 && line.broken)
      fill = 0;
    wasFixed = !dry;
    last = t;
    sleeve.position.set(dry ? -0.24 : 0, dry ? 0.23 : 0.87, dry ? 1.38 : 0);
    sleeve.rotation.y = dry ? -0.66 : 0;
    sleeve.rotation.z = dry ? 0.09 : 0;
    spill.visible = drops.visible = dry;
    drops.position.y = 0.66 + (t ? Math.sin(t * 7) * 0.13 : 0);
    const stroke = t ? Math.sin(t * 3 + line.marks) * 0.23 : 0;
    piston.position.y = stroke;
    levelGroup.position.y = 0.44 + 0.96 * fill + (dry ? 0 : stroke * 0.04);
    float.position.y = 0.48 + 2.05 * fill + (dry ? 0 : stroke * 0.18);
  };
}
