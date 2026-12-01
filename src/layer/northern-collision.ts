import * as THREE from "three";
type Part = [number, number, number, number, number, number, number, number?];
type Solid = {
  box: THREE.Box3;
  mesh: THREE.InstancedMesh;
  root: THREE.Object3D;
};
const bucket = (v: number) => Math.floor(v / 8);
export function northernCollisions() {
  const groups = new Map<string, Solid[]>();
  function register(
    parent: THREE.Object3D,
    mesh: THREE.InstancedMesh,
    parts: Part[],
  ) {
    parent.updateWorldMatrix(true, false);
    for (const [x, y, z, w, h, d, , tilt] of parts) {
      if (h < 0.12 && w < 0.9) continue;
      const localBox = new THREE.Box3(
        new THREE.Vector3(-w / 2, -h / 2, -d / 2),
        new THREE.Vector3(w / 2, h / 2, d / 2),
      );
      const transform = new THREE.Matrix4()
        .makeRotationZ(tilt ?? 0)
        .setPosition(x, y, z);
      const box = localBox.applyMatrix4(
        transform.premultiply(parent.matrixWorld),
      );
      const solid = { box, mesh, root: parent };
      for (let i = bucket(box.min.x); i <= bucket(box.max.x); i++)
        for (let j = bucket(box.min.z); j <= bucket(box.max.z); j++) {
          const k = i + ":" + j;
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k)!.push(solid);
        }
    }
  }
  function collides(x: number, y: number, z: number, r: number, h: number) {
    for (let i = bucket(x - r); i <= bucket(x + r); i++)
      for (let j = bucket(z - r); j <= bucket(z + r); j++)
        for (const { box, mesh, root } of groups.get(i + ":" + j) ?? []) {
          if (!mesh.visible || !root.visible) continue;
          if (
            x + r > box.min.x &&
            x - r < box.max.x &&
            z + r > box.min.z &&
            z - r < box.max.z &&
            y + h > box.min.y &&
            y < box.max.y
          )
            return true;
        }
    return false;
  }
  return { register, collides };
}
