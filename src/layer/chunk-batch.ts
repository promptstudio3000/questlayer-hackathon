// All loaded chunks of one material share a single BatchedMesh: one draw call per
// material with per-chunk frustum culling inside three.js, instead of one mesh per
// chunk and material. That keeps the draw count flat while the view distance grows.
import * as THREE from "three";
import type { LatticeBucket } from "./lattice-mesher";

const identity = new THREE.Matrix4();
type Spec = { vertices: number; cast: boolean; receive: boolean; order: number; sort: boolean };
const SPECS: Record<string, Spec> = {
  opaque: { vertices: 900_000, cast: true, receive: true, order: 0, sort: false },
  flora: { vertices: 160_000, cast: false, receive: true, order: 0, sort: false },
  glow: { vertices: 90_000, cast: false, receive: false, order: 0, sort: false },
  water: { vertices: 60_000, cast: false, receive: true, order: 1, sort: true },
  clear: { vertices: 12_000, cast: false, receive: false, order: 2, sort: true },
};
export type ChunkHandles = Record<string, number>;

function toGeometry(b: LatticeBucket, sway: boolean) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(b.normals, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(b.colors, 3));
  if (sway) g.setAttribute("sway", new THREE.Float32BufferAttribute(b.sway ?? new Array(b.positions.length / 3).fill(0), 1));
  g.setIndex(b.indices);
  return g;
}

export function createChunkBatches(scene: THREE.Scene, materials: Record<string, THREE.Material>, phone: boolean) {
  type Batch = { mesh: THREE.BatchedMesh; vertices: number; indices: number; instances: number; live: number };
  const batches = new Map<string, Batch>();
  function batchFor(name: string, need: number) {
    let b = batches.get(name);
    if (b) return b;
    const spec = SPECS[name], vertices = Math.max(Math.round(spec.vertices * (phone ? 0.5 : 1)), need * 4), instances = 192;
    const mesh = new THREE.BatchedMesh(instances, vertices, vertices * 2, materials[name]);
    mesh.name = "Gotchiverse chunks: " + name;
    // The batch spans the whole loaded world; chunks are culled one by one inside it.
    mesh.frustumCulled = false; mesh.perObjectFrustumCulled = true; mesh.sortObjects = spec.sort;
    mesh.castShadow = spec.cast; mesh.receiveShadow = spec.receive; mesh.renderOrder = spec.order;
    scene.add(mesh);
    b = { mesh, vertices, indices: vertices * 2, instances, live: 0 };
    batches.set(name, b);
    return b;
  }
  function place(b: Batch, geometry: THREE.BufferGeometry) {
    const count = geometry.getAttribute("position").count, indexed = geometry.getIndex()!.count;
    for (let attempt = 0; ; attempt++) {
      try {
        return b.mesh.addGeometry(geometry, count, indexed);
      } catch (error) {
        if (attempt === 0) b.mesh.optimize(); // reclaim the ranges of unloaded chunks
        else if (attempt === 1) { b.vertices = Math.round(Math.max(b.vertices * 1.5, b.vertices + count * 8)); b.indices = b.vertices * 2; b.mesh.setGeometrySize(b.vertices, b.indices); }
        else throw error;
      }
    }
  }
  return {
    /** Adds a meshed chunk; returns the handles to pass to remove(). */
    add(mesh: Record<string, LatticeBucket>): ChunkHandles {
      const handles: ChunkHandles = {};
      for (const [name, bucket] of Object.entries(mesh)) {
        if (!bucket.indices.length) continue;
        const geometry = toGeometry(bucket, name === "flora"), b = batchFor(name, bucket.positions.length / 3);
        if (b.live + 1 > b.instances) { b.instances *= 2; b.mesh.setInstanceCount(b.instances); }
        const id = place(b, geometry);
        b.mesh.setMatrixAt(b.mesh.addInstance(id), identity);
        b.live++;
        handles[name] = id;
        geometry.dispose();
      }
      return handles;
    },
    remove(handles: ChunkHandles | null | undefined) {
      if (!handles) return;
      for (const [name, id] of Object.entries(handles)) { const b = batches.get(name); if (b) { b.mesh.deleteGeometry(id); b.live--; } }
    },
    stats: () => Object.fromEntries([...batches].map(([name, b]) => [name, { vertices: b.vertices, live: b.live }])),
    dispose() { for (const b of batches.values()) { scene.remove(b.mesh); b.mesh.dispose(); } batches.clear(); },
  };
}
